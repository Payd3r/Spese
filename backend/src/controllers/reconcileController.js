import pool from '../config/database.js';
import { ValidationError } from '../middleware/errorHandler.js';

/** Allinea il saldo di un conto: crea una transazione di rettifica pari alla differenza. */
export const reconcileAccount = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const accountId = parseInt(req.params.id);
    const target = Number(String(req.body.balance ?? '').replace(',', '.'));
    if (!Number.isFinite(target)) throw new ValidationError('Saldo non valido');
    await client.query('BEGIN');
    const acc = (await client.query('SELECT id, currency FROM accounts WHERE id=$1 AND user_id=$2 FOR UPDATE', [accountId, req.user.id])).rows[0];
    if (!acc) throw new ValidationError('Conto non trovato');
    const current = Number((await client.query(
      `SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount ELSE -amount END),0) AS b FROM transactions WHERE account_id=$1`, [accountId])).rows[0].b);
    const diff = Math.round((target - current) * 100) / 100;
    if (diff === 0) { await client.query('ROLLBACK'); return res.json({ adjusted: false, balance: current }); }
    const type = diff > 0 ? 'income' : 'expense';
    const cat = (await client.query(
      `SELECT id FROM categories WHERE name='Altro' AND type=$1 AND (user_id=$2 OR user_id IS NULL) LIMIT 1`, [type, req.user.id])).rows[0];
    if (!cat) throw new ValidationError('Categoria "Altro" non trovata');
    const ins = await client.query(
      `INSERT INTO transactions (user_id, account_id, category_id, amount, type, title, note, transaction_date, source, ai_status)
       VALUES ($1,$2,$3,$4,$5,'Rettifica saldo',$6,NOW(),'reconciliation','skipped') RETURNING id`,
      [req.user.id, accountId, cat.id, Math.abs(diff), type, `Allineamento saldo da ${current.toFixed(2)} a ${target.toFixed(2)}`]);
    await client.query('COMMIT');
    res.status(201).json({ adjusted: true, transactionId: ins.rows[0].id, difference: diff, balance: target });
  } catch (e) { await client.query('ROLLBACK'); next(e); } finally { client.release(); }
};
