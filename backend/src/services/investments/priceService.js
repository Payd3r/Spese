import axios from 'axios';
import pool from '../../config/database.js';

export async function fetchYahooPrice(ticker) {
  const res = await axios.get(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=5d&interval=1d`,
    { timeout: 8000, headers: { 'User-Agent': 'Mozilla/5.0' } }
  );
  const meta = res.data?.chart?.result?.[0]?.meta;
  const price = Number(meta?.regularMarketPrice);
  if (!Number.isFinite(price) || price <= 0) throw new Error(`Prezzo non disponibile per ${ticker}`);
  return { price, currency: meta.currency };
}

/** Aggiorna i prezzi degli holding (un utente o tutti). Un ticker fallito non blocca gli altri. */
export async function refreshPrices(userId = null) {
  const { rows } = await pool.query(
    'SELECT id, ticker FROM holdings WHERE ($1::uuid IS NULL OR user_id = $1)', [userId]);
  const out = { updated: 0, errors: [] };
  for (const h of rows) {
    try {
      const { price, currency } = await fetchYahooPrice(h.ticker);
      if (currency !== 'EUR') throw new Error(`${h.ticker} quotato in ${currency}, atteso EUR`);
      await pool.query('UPDATE holdings SET last_price = $2, last_price_at = NOW() WHERE id = $1', [h.id, price]);
      await pool.query(
        `INSERT INTO price_history (holding_id, price_date, price) VALUES ($1, CURRENT_DATE, $2)
         ON CONFLICT (holding_id, price_date) DO UPDATE SET price = EXCLUDED.price`, [h.id, price]);
      out.updated += 1;
    } catch (e) {
      out.errors.push({ ticker: h.ticker, error: e.message });
    }
  }
  return out;
}
