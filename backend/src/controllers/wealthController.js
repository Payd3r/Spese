import pool from '../config/database.js';
import { ValidationError } from '../middleware/errorHandler.js';
import { computeNetWorth, saveNetWorthSnapshot } from '../services/investments/netWorthService.js';
import { refreshPrices } from '../services/investments/priceService.js';
import { getSettings, setSetting } from '../services/settings.js';
import { isKrakenConfigured } from '../services/investments/krakenClient.js';
import { convertCurrency } from '../services/currencyService.js';
import { liquiditySeries, isoDate } from '../services/metrics.js';

const SETTING_KEYS = ['fineco_base_capital', 'fineco_cash_residual', 'fineco_base_date', 'kraken_initial_capital_adjust', 'ai_lookback_days'];

const mapHolding = (h) => {
  const qty = Number(h.quantity), cost = Number(h.cost_basis);
  const price = h.last_price == null ? null : Number(h.last_price);
  const value = price == null ? cost : qty * price;
  return {
    id: h.id, isin: h.isin, ticker: h.ticker, name: h.name, quantity: qty, avgCost: Number(h.avg_cost),
    costBasis: cost, quantityConfirmed: h.quantity_confirmed, lastPrice: price, lastPriceAt: h.last_price_at,
    value: Math.round(value * 100) / 100, pnl: Math.round((value - cost) * 100) / 100,
    pnlPct: cost > 0 ? Math.round(((value - cost) / cost) * 10000) / 100 : 0,
  };
};

export const getOverview = async (req, res, next) => {
  try {
    const live = req.query.live === '1';
    const nw = await computeNetWorth(req.user.id, { liveKraken: live });
    const hs = await pool.query('SELECT * FROM holdings WHERE user_id=$1 ORDER BY cost_basis DESC', [req.user.id]);
    res.json({ ...nw, holdings: hs.rows.map(mapHolding), krakenConfigured: isKrakenConfigured() });
  } catch (e) { next(e); }
};

export const getHistory = async (req, res, next) => {
  try {
    const days = Math.min(parseInt(req.query.days) || 365, 3650);
    const { rows } = await pool.query(
      `SELECT snapshot_date, liquidity, fineco_value, kraken_value, receivables, net_invested, market_value, net_worth
       FROM net_worth_snapshots WHERE user_id=$1 AND snapshot_date >= CURRENT_DATE - $2::int ORDER BY snapshot_date`,
      [req.user.id, days]);
    res.json(rows.map((r) => ({
      date: r.snapshot_date.toISOString ? r.snapshot_date.toISOString().slice(0, 10) : r.snapshot_date,
      liquidity: Number(r.liquidity), finecoValue: Number(r.fineco_value), krakenValue: Number(r.kraken_value),
      receivables: Number(r.receivables), netInvested: Number(r.net_invested), marketValue: Number(r.market_value), netWorth: Number(r.net_worth),
    })));
  } catch (e) { next(e); }
};

/** Liquidita' giornaliera (solo conti 'liquidity') ricostruita dai movimenti: serve per delta e sparkline reali, indipendenti dagli snapshot. */
export const getLiquidityHistory = async (req, res, next) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days) || 30, 1), 3650);
    const base = req.user.default_currency;
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
    const { rows: cur } = await pool.query(
      `SELECT a.currency, COALESCE(SUM(CASE WHEN t.type='income' THEN t.amount ELSE -t.amount END),0) AS bal
       FROM accounts a LEFT JOIN transactions t ON t.account_id=a.id WHERE a.user_id=$1 AND a.kind='liquidity' GROUP BY a.currency`, [req.user.id]);
    const { rows: fl } = await pool.query(
      `SELECT to_char(t.transaction_date::date,'YYYY-MM-DD') AS date, a.currency,
              SUM(CASE WHEN t.type='income' THEN t.amount ELSE -t.amount END) AS net
       FROM transactions t JOIN accounts a ON a.id=t.account_id
       WHERE t.user_id=$1 AND a.kind='liquidity' AND t.transaction_date >= $2 GROUP BY 1,2`, [req.user.id, from]);
    const rates = {};
    for (const c of new Set(cur.map((r) => r.currency))) rates[c] = c === base ? 1 : (await convertCurrency(10000, c, base)) / 10000;
    const current = Object.fromEntries(cur.map((r) => [r.currency, Number(r.bal)]));
    res.json(liquiditySeries(current, fl.map((f) => ({ ...f, net: Number(f.net) })), { days, today: isoDate(today), rates, base }));
  } catch (e) { next(e); }
};

/** "Sincronizza ora": prezzi ETF + equity Kraken + snapshot. */
export const syncNow = async (req, res, next) => {
  try {
    const prices = await refreshPrices(req.user.id);
    const nw = await saveNetWorthSnapshot(req.user.id, { liveKraken: true });
    res.json({ prices, netWorth: nw });
  } catch (e) { next(e); }
};

export const refreshPricesOnly = async (req, res, next) => {
  try { res.json(await refreshPrices(req.user.id)); } catch (e) { next(e); }
};

export const updateHolding = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    const { quantity, costBasis, ticker, avgCost } = req.body;
    const cur = (await pool.query('SELECT * FROM holdings WHERE id=$1 AND user_id=$2', [id, req.user.id])).rows[0];
    if (!cur) throw new ValidationError('Posizione non trovata');
    const qty = quantity != null ? Number(quantity) : Number(cur.quantity);
    const cost = costBasis != null ? Number(costBasis) : avgCost != null ? Number(avgCost) * qty : Number(cur.cost_basis);
    if (![qty, cost].every(Number.isFinite) || qty < 0 || cost < 0) throw new ValidationError('Quote o costo non validi');
    const upd = await pool.query(
      `UPDATE holdings SET quantity=$3, cost_basis=$4, avg_cost=$5, ticker=COALESCE($6, ticker),
         quantity_confirmed = quantity_confirmed OR $7
       WHERE id=$1 AND user_id=$2 RETURNING *`,
      [id, req.user.id, qty, cost, qty > 0 ? cost / qty : 0, ticker ? String(ticker).trim().toUpperCase() : null, quantity != null]);
    res.json(mapHolding(upd.rows[0]));
  } catch (e) { next(e); }
};

export const getWealthSettings = async (req, res, next) => {
  try {
    const s = await getSettings(req.user.id);
    res.json(Object.fromEntries(SETTING_KEYS.map((k) => [k, s[k] ?? null])));
  } catch (e) { next(e); }
};

export const updateWealthSettings = async (req, res, next) => {
  try {
    for (const [k, v] of Object.entries(req.body || {})) {
      if (!SETTING_KEYS.includes(k)) continue;
      if (k !== 'fineco_base_date' && !Number.isFinite(Number(v))) throw new ValidationError(`Valore non valido per ${k}`);
      await setSetting(req.user.id, k, v);
    }
    res.json(await getSettings(req.user.id));
  } catch (e) { next(e); }
};
