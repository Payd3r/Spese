import pool from '../config/database.js';
import { ValidationError } from '../middleware/errorHandler.js';
import { convertCurrency } from '../services/currencyService.js';
import { COUNTED_SQL as COUNTED, summarize, savingsRatio, paceRatio, paceStatus, clampDay, r2 } from '../services/metrics.js';

async function incomeExpense(userId, cur, start, end) {
  const { rows } = await pool.query(
    `SELECT t.type, SUM(t.amount) AS total, a.currency
     FROM transactions t JOIN accounts a ON a.id=t.account_id JOIN categories c ON c.id=t.category_id
     WHERE t.user_id=$1 AND t.transaction_date >= $2 AND t.transaction_date < $3 AND ${COUNTED}
     GROUP BY t.type, a.currency`, [userId, start, end]);
  let income = 0, expense = 0;
  for (const r of rows) {
    const v = await convertCurrency(Number(r.total), r.currency, cur);
    if (r.type === 'income') income += v; else expense += v;
  }
  return { income, expense };
}

// percentuale con 1 decimale (formato storico di questo endpoint); null senza entrate
const rate = (i, e) => { const r = savingsRatio(i, e); return r == null ? null : Math.round(r * 1000) / 10; };

export const savingsRate = async (req, res, next) => {
  try {
    const now = new Date();
    const y = parseInt(req.query.year) || now.getFullYear();
    const m = parseInt(req.query.month) || now.getMonth() + 1;
    const cur = req.user.default_currency;
    const month = await incomeExpense(req.user.id, cur, new Date(y, m - 1, 1), new Date(y, m, 1));
    const year = await incomeExpense(req.user.id, cur, new Date(y, 0, 1), new Date(y + 1, 0, 1));
    const monthly = [];
    for (let i = 1; i <= 12; i++) {
      const v = await incomeExpense(req.user.id, cur, new Date(y, i - 1, 1), new Date(y, i, 1));
      monthly.push({ month: i, income: r2(v.income), expense: r2(v.expense), rate: rate(v.income, v.expense) });
    }
    res.json({
      currency: cur, year: y, month: m,
      monthRate: { income: r2(month.income), expense: r2(month.expense), rate: rate(month.income, month.expense) },
      yearRate: { income: r2(year.income), expense: r2(year.expense), rate: rate(year.income, year.expense) },
      monthly,
    });
  } catch (e) { next(e); }
};

const FEE_PATTERN = '(commission|canone|consulenza|advice plus|bollo|spese tenuta|costi? |fee\\b|imposta di bollo|spese bancarie)';

export const fees = async (req, res, next) => {
  try {
    const cur = req.user.default_currency;
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const { rows } = await pool.query(
      `SELECT t.id, t.title, t.amount, t.transaction_date, a.currency, a.name AS account_name
       FROM transactions t JOIN accounts a ON a.id=t.account_id JOIN categories c ON c.id=t.category_id
       WHERE t.user_id=$1 AND t.type='expense' AND ${COUNTED}
         AND t.transaction_date >= $2 AND t.transaction_date < $3
         AND (EXISTS (SELECT 1 FROM transaction_tags tt JOIN tags g ON g.id=tt.tag_id WHERE tt.transaction_id=t.id AND g.name='commissioni')
              OR COALESCE(t.raw_description, t.title) ~* $4)
       ORDER BY t.transaction_date DESC`, [req.user.id, new Date(year, 0, 1), new Date(year + 1, 0, 1), FEE_PATTERN]);
    const byMonth = Array(12).fill(0);
    let total = 0;
    const items = [];
    for (const r of rows) {
      const v = await convertCurrency(Number(r.amount), r.currency, cur);
      total += v; byMonth[new Date(r.transaction_date).getMonth()] += v;
      items.push({ id: r.id, title: r.title, amount: r2(v), date: r.transaction_date, account: r.account_name });
    }
    res.json({ currency: cur, year, total: r2(total), byMonth: byMonth.map(r2), items: items.slice(0, 50) });
  } catch (e) { next(e); }
};

/** Quante volte una ricorrenza cade nel mese/giorni indicati. */
function occursInMonth(rec, month1) {
  if (rec.frequency === 'monthly') return true;
  const step = rec.frequency === 'quarterly' ? 3 : 12;
  return (((month1 - rec.start_month) % step) + step) % step === 0;
}

export const monthForecast = async (req, res, next) => {
  try {
    const cur = req.user.default_currency;
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const today = now.getDate();
    const { rows: accs } = await pool.query(
      `SELECT a.currency, COALESCE((SELECT SUM(CASE WHEN type='income' THEN amount ELSE -amount END) FROM transactions WHERE account_id=a.id),0) AS balance
       FROM accounts a WHERE a.user_id=$1 AND a.kind='liquidity'`, [req.user.id]);
    let liquidity = 0;
    for (const a of accs) liquidity += await convertCurrency(Number(a.balance), a.currency, cur);

    const { rows: recs } = await pool.query(
      `SELECT r.*, a.currency FROM recurring_expenses r LEFT JOIN accounts a ON a.id=r.account_id
       WHERE r.user_id=$1 AND r.active`, [req.user.id]);
    let remaining = 0; const upcoming = [];
    for (const r of recs) {
      if (!occursInMonth(r, now.getMonth() + 1)) continue;
      const day = Math.min(r.day_of_month, lastDay);
      if (day <= today) continue; // già addebitata (o oggi): è già nel saldo
      const v = await convertCurrency(Number(r.amount), r.currency || cur, cur);
      remaining += v; upcoming.push({ id: r.id, title: r.title, amount: r2(v), day });
    }
    res.json({ currency: cur, liquidity: r2(liquidity), remainingRecurring: r2(remaining), projected: r2(liquidity - remaining), upcoming });
  } catch (e) { next(e); }
};

/** Semaforo: spesa cumulata del mese corrente vs media degli ultimi 6 mesi allo stesso giorno. */
export const spendingPace = async (req, res, next) => {
  try {
    const cur = req.user.default_currency;
    const now = new Date();
    const day = now.getDate();
    // stesso giorno del mese, clampato alla lunghezza del mese (31 -> 28 a febbraio)
    const spentUpTo = async (y, m) => {
      const end = new Date(y, m, clampDay(y, m, day) + 1);
      const v = await incomeExpense(req.user.id, cur, new Date(y, m, 1), end);
      return v.expense;
    };
    const current = await spentUpTo(now.getFullYear(), now.getMonth());
    const past = [];
    for (let i = 1; i <= 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      past.push(await spentUpTo(d.getFullYear(), d.getMonth()));
    }
    const { average, monthsUsed, ratio } = paceRatio(current, past);
    res.json({ currency: cur, day, current: r2(current), average: r2(average), ratio: ratio == null ? null : Math.round(ratio * 100) / 100, status: paceStatus(ratio), monthsUsed });
  } catch (e) { next(e); }
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const nextDay = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d + 1); };

/**
 * Riepilogo unico (valuta base, esclusioni standard) di un intervallo [start, end] inclusivo:
 * totali, tasso di risparmio, categorie di spesa, barre mensili, giorni, top merchant/tag.
 * E' la fonte per Oggi e Analisi.
 */
export const summary = async (req, res, next) => {
  try {
    const { start, end } = req.query;
    const monthlyFrom = req.query.monthlyFrom || start;
    if (![start, end, monthlyFrom].every((v) => DATE_RE.test(String(v))) || end < start) throw new ValidationError('Intervallo non valido (start/end YYYY-MM-DD)');
    const base = req.user.default_currency;
    const lo = monthlyFrom < start ? monthlyFrom : start;
    const categoryId = req.query.categoryId ? parseInt(req.query.categoryId) : null;
    const { rows } = await pool.query(
      `SELECT t.id, t.type, t.amount, t.transaction_date AS date, a.currency, t.title, c.id AS category_id, c.name AS category_name,
              c.icon AS category_icon, c.color AS category_color,
              COALESCE((SELECT array_agg(g.name) FROM transaction_tags tt JOIN tags g ON g.id=tt.tag_id WHERE tt.transaction_id=t.id), '{}') AS tags
       FROM transactions t JOIN accounts a ON a.id=t.account_id JOIN categories c ON c.id=t.category_id
       WHERE t.user_id=$1 AND t.transaction_date >= $2 AND t.transaction_date < $3 AND ${COUNTED}
         AND ($4::int IS NULL OR t.category_id = $4)`,
      [req.user.id, lo, nextDay(end), categoryId]);
    const rates = {};
    for (const cur of new Set(rows.map((r) => r.currency))) rates[cur] = cur === base ? 1 : (await convertCurrency(10000, cur, base)) / 10000; // precisione: convertCurrency arrotonda a 2 decimali
    const out = summarize(rows.map((r) => ({
      type: r.type, amount: r.amount, date: r.date, currency: r.currency, title: r.title, tags: r.tags,
      categoryId: r.category_id, categoryName: r.category_name, categoryIcon: r.category_icon, categoryColor: r.category_color,
    })), { start, end, monthlyFrom: lo, rates, base });
    res.json({ currency: base, start, end, ...out });
  } catch (e) { next(e); }
};

// ===== Spese ricorrenti (CRUD) =====
const mapRec = (r) => ({ id: r.id, title: r.title, amount: Number(r.amount), frequency: r.frequency, dayOfMonth: r.day_of_month,
  startMonth: r.start_month, accountId: r.account_id, categoryId: r.category_id, active: r.active });

const toNum = (v) => Number(String(v ?? '').replace(',', '.'));

function validateRec(b) {
  if (!b.title || !(toNum(b.amount) > 0)) throw new ValidationError('Titolo e importo (>0) obbligatori');
  const f = b.frequency || 'monthly';
  if (!['monthly', 'quarterly', 'yearly'].includes(f)) throw new ValidationError('Frequenza non valida');
  const day = Number(b.dayOfMonth || 1);
  if (!(day >= 1 && day <= 31)) throw new ValidationError('Giorno non valido');
  return { f, day, startMonth: Math.min(12, Math.max(1, Number(b.startMonth || 1))) };
}

export const listRecurring = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM recurring_expenses WHERE user_id=$1 ORDER BY day_of_month, title', [req.user.id]);
    res.json(rows.map(mapRec));
  } catch (e) { next(e); }
};

export const saveRecurring = async (req, res, next) => {
  try {
    const b = req.body; const { f, day, startMonth } = validateRec(b);
    const id = req.params.id ? parseInt(req.params.id) : null;
    const args = [req.user.id, b.title, toNum(b.amount), f, day, startMonth, b.accountId || null, b.categoryId || null, b.active !== false];
    const q = id
      ? await pool.query(`UPDATE recurring_expenses SET title=$2, amount=$3, frequency=$4, day_of_month=$5, start_month=$6, account_id=$7, category_id=$8, active=$9
          WHERE user_id=$1 AND id=$10 RETURNING *`, [...args, id])
      : await pool.query(`INSERT INTO recurring_expenses (user_id,title,amount,frequency,day_of_month,start_month,account_id,category_id,active)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, args);
    if (!q.rows[0]) throw new ValidationError('Spesa ricorrente non trovata');
    res.status(id ? 200 : 201).json(mapRec(q.rows[0]));
  } catch (e) { next(e); }
};

export const deleteRecurring = async (req, res, next) => {
  try {
    await pool.query('DELETE FROM recurring_expenses WHERE id=$1 AND user_id=$2', [parseInt(req.params.id), req.user.id]);
    res.json({ success: true });
  } catch (e) { next(e); }
};
