import { timingSafeEqual } from 'node:crypto';
import pool from '../config/database.js';

const hits = new Map(); // rate limit minimale per IP: 30 richieste / minuto
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 30;
}

function tokenOk(header) {
  const key = process.env.WEBHOOK_API_KEY;
  if (!key || !header?.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7)); const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const quickExpense = async (req, res, next) => {
  try {
    if (rateLimited(req.ip)) return res.status(429).json({ error: 'Troppe richieste' });
    if (!tokenOk(req.headers.authorization)) return res.status(401).json({ error: 'Non autorizzato' });

    const amount = Number(String(req.body.amount ?? '').replace(',', '.'));
    const description = String(req.body.description || '').trim();
    if (!(amount > 0) || !description) return res.status(400).json({ error: 'amount (>0) e description sono obbligatori' });

    const user = (await pool.query('SELECT id FROM users ORDER BY created_at LIMIT 1')).rows[0];
    if (!user) return res.status(500).json({ error: 'Nessun utente' });

    const accName = String(req.body.account || 'Contanti').trim();
    const acc = (await pool.query('SELECT id, name FROM accounts WHERE user_id=$1 AND lower(name)=lower($2)', [user.id, accName])).rows[0];
    if (!acc) return res.status(400).json({ error: `Conto "${accName}" non trovato` });

    const findCat = async (name) => (await pool.query(
      `SELECT id FROM categories WHERE type='expense' AND (user_id=$1 OR user_id IS NULL) AND lower(name)=lower($2) LIMIT 1`, [user.id, name])).rows[0];
    const cat = (req.body.category && await findCat(String(req.body.category))) || await findCat('Altro');
    if (!cat) return res.status(500).json({ error: 'Categoria "Altro" non trovata' });

    const reqId = /^[0-9a-f-]{36}$/i.test(req.body.clientRequestId || '') ? req.body.clientRequestId : null;
    if (reqId) {
      const dup = await pool.query('SELECT id FROM transactions WHERE user_id=$1 AND client_request_id=$2', [user.id, reqId]);
      if (dup.rows[0]) return res.json({ success: true, id: dup.rows[0].id, duplicate: true });
    }
    const r = await pool.query(
      `INSERT INTO transactions (user_id, account_id, category_id, amount, type, title, transaction_date, source, ai_status, client_request_id)
       VALUES ($1,$2,$3,$4,'expense',$5,NOW(),'webhook','skipped',$6) RETURNING id`,
      [user.id, acc.id, cat.id, amount, description.slice(0, 255), reqId]);
    res.status(201).json({ success: true, id: r.rows[0].id, account: acc.name });
  } catch (e) { next(e); }
};
