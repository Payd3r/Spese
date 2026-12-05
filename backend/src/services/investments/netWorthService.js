import pool from '../../config/database.js';
import { convertCurrency } from '../currencyService.js';
import { getSettings } from '../settings.js';
import { fetchKrakenAccounts, extractEquityUsd, isKrakenConfigured } from './krakenClient.js';

const r2 = (n) => Math.round(n * 100) / 100;

async function getUser(userId) {
  const { rows } = await pool.query('SELECT id, default_currency FROM users WHERE id = $1', [userId]);
  return rows[0];
}

/** Trasferimenti netti (entrate - uscite categoria Trasferimento) verso un insieme di conti. */
async function netTransfers(userId, where, params, fromDate = null) {
  const { rows } = await pool.query(
    `SELECT COALESCE(SUM(CASE WHEN t.type='income' THEN t.amount ELSE -t.amount END),0) AS net, a.currency
     FROM transactions t JOIN accounts a ON a.id=t.account_id JOIN categories c ON c.id=t.category_id
     WHERE t.user_id=$1 AND c.name='Trasferimento' AND ${where}
       AND ($${params.length + 2}::date IS NULL OR t.transaction_date::date > $${params.length + 2}::date)
     GROUP BY a.currency`, [userId, ...params, fromDate]);
  return rows;
}

async function toDefault(rows, cur) {
  let sum = 0;
  for (const r of rows) sum += await convertCurrency(Number(r.net), r.currency, cur);
  return sum;
}

export async function getKrakenAccountName() { return 'kraken'; }

export async function computeNetWorth(userId, { liveKraken = false } = {}) {
  const user = await getUser(userId);
  const cur = user.default_currency;
  const s = await getSettings(userId);

  // Liquidità
  const { rows: accs } = await pool.query(
    `SELECT a.id, a.currency, a.kind, lower(a.name) AS lname,
       COALESCE((SELECT SUM(CASE WHEN type='income' THEN amount ELSE -amount END)
                 FROM transactions WHERE account_id=a.id),0) AS balance
     FROM accounts a WHERE a.user_id=$1`, [userId]);
  let liquidity = 0;
  for (const a of accs) {
    if (a.kind === 'liquidity') liquidity += await convertCurrency(Number(a.balance), a.currency, cur);
  }

  // Crediti: prestiti attivi non ancora restituiti
  const { rows: loans } = await pool.query(
    `SELECT l.currency, l.amount - COALESCE((SELECT SUM(amount) FROM loan_repayments r WHERE r.loan_id=l.id),0) AS due
     FROM loans l WHERE l.user_id=$1 AND l.status='active'`, [userId]);
  let receivables = 0;
  for (const l of loans) receivables += Math.max(0, await convertCurrency(Number(l.due), l.currency, cur));

  // Fineco: capitale versato = base + trasferimenti successivi verso conti investimento (non Kraken)
  const fineBase = Number(s.fineco_base_capital || 0);
  const cashResidual = Number(s.fineco_cash_residual || 0);
  const later = await toDefault(
    await netTransfers(userId, `a.kind='investment' AND lower(a.name) <> 'kraken' AND COALESCE(t.note,'') NOT ILIKE '%interactive broker%'`, [], s.fineco_base_date || null), cur);
  // Interactive Brokers: giroconti con nota "interactive broker", valutati al costo (separati da Fineco).
  const ibCapital = await toDefault(
    await netTransfers(userId, `a.kind='investment' AND lower(a.name) <> 'kraken' AND COALESCE(t.note,'') ILIKE '%interactive broker%'`, []), cur);
  const fineNetInvested = fineBase + later;

  const { rows: hs } = await pool.query(
    'SELECT quantity, cost_basis, last_price FROM holdings WHERE user_id=$1 AND broker=$2', [userId, 'fineco']);
  let etfValue = 0, etfCost = 0;
  for (const h of hs) {
    const cost = Number(h.cost_basis);
    etfCost += cost;
    etfValue += h.last_price ? Number(h.quantity) * Number(h.last_price) : cost;
  }
  // Capitale versato non ancora allocato in ETF: valutato al costo finché non aggiorni le quote.
  const unallocated = Math.max(0, fineNetInvested - etfCost - cashResidual);
  const finecoValue = etfValue + cashResidual + unallocated;

  // Kraken
  const krakenDeposits = (await toDefault(
    await netTransfers(userId, `lower(a.name)='kraken'`, []), cur)) + Number(s.kraken_initial_capital_adjust || 0);
  let krakenValue = 0, krakenSource = 'none';
  if (liveKraken && isKrakenConfigured()) {
    try {
      const snap = await snapshotKraken(userId);
      krakenValue = snap.equityEur; krakenSource = 'live';
    } catch (e) { krakenSource = `error: ${e.message}`; }
  }
  if (krakenSource !== 'live') {
    const { rows } = await pool.query(
      'SELECT equity_eur FROM kraken_snapshots WHERE user_id=$1 ORDER BY snapshot_date DESC LIMIT 1', [userId]);
    if (rows[0]) { krakenValue = Number(rows[0].equity_eur); krakenSource = krakenSource === 'none' ? 'last_snapshot' : krakenSource + ' (last_snapshot)'; }
  }

  const netInvested = fineNetInvested + krakenDeposits + ibCapital;
  const marketValue = finecoValue + krakenValue + ibCapital;
  return {
    currency: cur,
    liquidity: r2(liquidity), receivables: r2(receivables),
    fineco: { netInvested: r2(fineNetInvested), value: r2(finecoValue), pnl: r2(finecoValue - fineNetInvested),
      etfValue: r2(etfValue), etfCost: r2(etfCost), cashResidual: r2(cashResidual), unallocated: r2(unallocated) },
    kraken: { netDeposits: r2(krakenDeposits), value: r2(krakenValue), pnl: r2(krakenValue - krakenDeposits), source: krakenSource },
    interactiveBrokers: { value: r2(ibCapital) },
    netInvested: r2(netInvested), marketValue: r2(marketValue),
    investmentPnl: r2(marketValue - netInvested),
    netWorth: r2(liquidity + marketValue + receivables),
  };
}

export async function snapshotKraken(userId) {
  const user = await getUser(userId);
  const data = await fetchKrakenAccounts();
  const { equityUsd, parts } = extractEquityUsd(data);
  const rate = await convertCurrency(1, 'USD', user.default_currency);
  const equityEur = equityUsd * rate;
  const s = await getSettings(userId);
  const deposits = (await toDefault(await netTransfers(userId, `lower(a.name)='kraken'`, []), user.default_currency))
    + Number(s.kraken_initial_capital_adjust || 0);
  await pool.query(
    `INSERT INTO kraken_snapshots (user_id, snapshot_date, equity_usd, fx_rate, equity_eur, net_deposits_eur, bot_pnl_eur, raw)
     VALUES ($1, CURRENT_DATE, $2,$3,$4,$5,$6,$7)
     ON CONFLICT (user_id, snapshot_date) DO UPDATE SET equity_usd=EXCLUDED.equity_usd, fx_rate=EXCLUDED.fx_rate,
       equity_eur=EXCLUDED.equity_eur, net_deposits_eur=EXCLUDED.net_deposits_eur, bot_pnl_eur=EXCLUDED.bot_pnl_eur, raw=EXCLUDED.raw`,
    [userId, r2(equityUsd), rate, r2(equityEur), r2(deposits), r2(equityEur - deposits), JSON.stringify({ parts })]);
  return { equityUsd: r2(equityUsd), equityEur: r2(equityEur), netDeposits: r2(deposits), botPnl: r2(equityEur - deposits) };
}

export async function saveNetWorthSnapshot(userId, { liveKraken = true } = {}) {
  const nw = await computeNetWorth(userId, { liveKraken });
  await pool.query(
    `INSERT INTO net_worth_snapshots (user_id, snapshot_date, liquidity, fineco_value, kraken_value, receivables, net_invested, market_value, net_worth)
     VALUES ($1, CURRENT_DATE, $2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (user_id, snapshot_date) DO UPDATE SET liquidity=EXCLUDED.liquidity, fineco_value=EXCLUDED.fineco_value,
       kraken_value=EXCLUDED.kraken_value, receivables=EXCLUDED.receivables, net_invested=EXCLUDED.net_invested,
       market_value=EXCLUDED.market_value, net_worth=EXCLUDED.net_worth`,
    [userId, nw.liquidity, nw.fineco.value, nw.kraken.value, nw.receivables, nw.netInvested, nw.marketValue, nw.netWorth]);
  return nw;
}
