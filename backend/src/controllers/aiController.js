import pool from '../config/database.js';
import { ValidationError } from '../middleware/errorHandler.js';
import { runEnrichment, runState, ensureDefaultTags, normalizeTagName, merchantKey } from '../services/ai/enrichmentWorker.js';
import { isLlmReachable, llmModel, llmUrl } from '../services/ai/ollamaClient.js';

// ===== Tag =====
export const listTags = async (req, res, next) => {
  try {
    await ensureDefaultTags(req.user.id);
    const { rows } = await pool.query(
      `SELECT g.id, g.name, (SELECT COUNT(*) FROM transaction_tags tt WHERE tt.tag_id = g.id)::int AS usage
       FROM tags g WHERE g.user_id=$1 ORDER BY g.name`, [req.user.id]);
    res.json(rows);
  } catch (e) { next(e); }
};

export const createTag = async (req, res, next) => {
  try {
    const name = normalizeTagName(req.body.name);
    if (!name) throw new ValidationError('Nome tag obbligatorio');
    const { rows } = await pool.query(
      'INSERT INTO tags (user_id, name) VALUES ($1,$2) RETURNING id, name', [req.user.id, name]);
    res.status(201).json(rows[0]);
  } catch (e) { next(e); }
};

export const renameTag = async (req, res, next) => {
  try {
    const name = normalizeTagName(req.body.name);
    if (!name) throw new ValidationError('Nome tag obbligatorio');
    const { rows } = await pool.query(
      'UPDATE tags SET name=$3 WHERE id=$1 AND user_id=$2 RETURNING id, name', [parseInt(req.params.id), req.user.id, name]);
    if (!rows[0]) throw new ValidationError('Tag non trovato');
    res.json(rows[0]);
  } catch (e) { next(e); }
};

export const deleteTag = async (req, res, next) => {
  try {
    await pool.query('DELETE FROM tags WHERE id=$1 AND user_id=$2', [parseInt(req.params.id), req.user.id]);
    res.json({ success: true });
  } catch (e) { next(e); }
};

/** Imposta i tag di una transazione (max 2 per l'AI, libero per l'utente). */
export const setTransactionTags = async (req, res, next) => {
  try {
    const txId = parseInt(req.params.id);
    const ids = (req.body.tagIds || []).map(Number).filter(Number.isInteger);
    const own = await pool.query('SELECT 1 FROM transactions WHERE id=$1 AND user_id=$2', [txId, req.user.id]);
    if (!own.rowCount) throw new ValidationError('Transazione non trovata');
    const valid = await pool.query('SELECT id FROM tags WHERE user_id=$1 AND id = ANY($2::int[])', [req.user.id, ids]);
    await pool.query('DELETE FROM transaction_tags WHERE transaction_id=$1', [txId]);
    for (const t of valid.rows) {
      await pool.query('INSERT INTO transaction_tags (transaction_id, tag_id) VALUES ($1,$2)', [txId, t.id]);
    }
    res.json({ success: true });
  } catch (e) { next(e); }
};

/** Assegnazione massiva: aggiunge e/o rimuove tag su più transazioni dell'utente. */
export const bulkTransactionTags = async (req, res, next) => {
  try {
    const toInts = (v) => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(Number.isInteger))];
    const txIds = toInts(req.body.transactionIds);
    const addIds = toInts(req.body.addTagIds);
    const removeIds = toInts(req.body.removeTagIds);
    if (!txIds.length || (!addIds.length && !removeIds.length)) throw new ValidationError('Seleziona transazioni e tag');
    if (txIds.length > 2000) throw new ValidationError('Troppe transazioni selezionate');
    const owned = (await pool.query('SELECT id FROM transactions WHERE user_id=$1 AND id = ANY($2::int[])', [req.user.id, txIds])).rows.map((r) => r.id);
    const tagsOwned = (await pool.query('SELECT id FROM tags WHERE user_id=$1 AND id = ANY($2::int[])', [req.user.id, [...addIds, ...removeIds]])).rows.map((r) => r.id);
    const add = addIds.filter((i) => tagsOwned.includes(i));
    const remove = removeIds.filter((i) => tagsOwned.includes(i));
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (add.length) {
        await client.query(
          `INSERT INTO transaction_tags (transaction_id, tag_id)
           SELECT t, g FROM unnest($1::int[]) t CROSS JOIN unnest($2::int[]) g ON CONFLICT DO NOTHING`, [owned, add]);
      }
      if (remove.length) {
        await client.query('DELETE FROM transaction_tags WHERE transaction_id = ANY($1::int[]) AND tag_id = ANY($2::int[])', [owned, remove]);
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    res.json({ success: true, transactions: owned.length });
  } catch (e) { next(e); }
};

// ===== Inbox da revisionare =====
const REVIEW_SELECT = `
  SELECT t.id, t.title, t.raw_description, t.note, t.amount, t.type, t.transaction_date, t.category_id,
    a.name AS account_name, a.currency, c.name AS category_name, c.icon AS category_icon,
    COALESCE((SELECT json_agg(json_build_object('id', g.id, 'name', g.name) ORDER BY g.name)
      FROM transaction_tags tt JOIN tags g ON g.id = tt.tag_id WHERE tt.transaction_id = t.id), '[]'::json) AS tags
  FROM transactions t JOIN accounts a ON a.id=t.account_id JOIN categories c ON c.id=t.category_id`;

export const reviewCount = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS count FROM transactions WHERE user_id=$1 AND review_status='pending_review'`, [req.user.id]);
    res.json(rows[0]);
  } catch (e) { next(e); }
};

export const listReview = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `${REVIEW_SELECT} WHERE t.user_id=$1 AND t.review_status='pending_review'
       ORDER BY t.transaction_date DESC LIMIT 200`, [req.user.id]);
    res.json(rows.map((r) => ({
      id: r.id, title: r.title, rawDescription: r.raw_description, note: r.note, amount: Number(r.amount), type: r.type,
      transactionDate: r.transaction_date, categoryId: r.category_id, categoryName: r.category_name, categoryIcon: r.category_icon,
      accountName: r.account_name, currency: r.currency, tags: r.tags,
    })));
  } catch (e) { next(e); }
};

export const confirmReview = async (req, res, next) => {
  try {
    const ids = req.body.ids?.length ? req.body.ids.map(Number) : [parseInt(req.params.id)];
    await pool.query(
      `UPDATE transactions SET review_status='reviewed' WHERE user_id=$1 AND id = ANY($2::int[])`, [req.user.id, ids]);
    res.json({ success: true, confirmed: ids.length });
  } catch (e) { next(e); }
};

/** Corregge categoria/titolo/tag e conferma; la correzione aggiorna la cache esercenti. */
export const correctReview = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const id = parseInt(req.params.id);
    const { categoryId, title, tagIds } = req.body;
    await client.query('BEGIN');
    const tx = (await client.query('SELECT * FROM transactions WHERE id=$1 AND user_id=$2 FOR UPDATE', [id, req.user.id])).rows[0];
    if (!tx) throw new ValidationError('Transazione non trovata');
    if (categoryId != null) {
      const c = (await client.query('SELECT type FROM categories WHERE id=$1 AND (user_id=$2 OR user_id IS NULL)', [categoryId, req.user.id])).rows[0];
      if (!c || c.type !== tx.type) throw new ValidationError('Categoria non valida per il tipo di transazione');
    }
    await client.query(
      `UPDATE transactions SET category_id=COALESCE($3, category_id), title=COALESCE($4, title), review_status='reviewed' WHERE id=$1 AND user_id=$2`,
      [id, req.user.id, categoryId ?? null, title ? String(title).slice(0, 255) : null]);
    let finalTags = null;
    if (Array.isArray(tagIds)) {
      const valid = (await client.query('SELECT id FROM tags WHERE user_id=$1 AND id = ANY($2::int[])', [req.user.id, tagIds.map(Number)])).rows.map((r) => r.id);
      await client.query('DELETE FROM transaction_tags WHERE transaction_id=$1', [id]);
      for (const t of valid) await client.query('INSERT INTO transaction_tags VALUES ($1,$2)', [id, t]);
      finalTags = valid;
    }
    const key = merchantKey(tx.raw_description || tx.title);
    if (key.length >= 3) {
      const cur = (await client.query('SELECT title, category_id FROM transactions WHERE id=$1', [id])).rows[0];
      const tagsNow = finalTags ?? (await client.query('SELECT tag_id FROM transaction_tags WHERE transaction_id=$1', [id])).rows.map((r) => r.tag_id);
      await client.query(
        `INSERT INTO merchant_rules (user_id, raw_key, merchant_name, category_id, tag_ids) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (user_id, raw_key) DO UPDATE SET merchant_name=EXCLUDED.merchant_name, category_id=EXCLUDED.category_id, tag_ids=EXCLUDED.tag_ids`,
        [req.user.id, key, cur.title, cur.category_id, tagsNow]);
    }
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (e) { await client.query('ROLLBACK'); next(e); } finally { client.release(); }
};

// ===== Worker =====
export const aiStatus = async (req, res, next) => {
  try {
    const counts = await pool.query(
      `SELECT ai_status, COUNT(*)::int AS n FROM transactions WHERE user_id=$1 GROUP BY ai_status`, [req.user.id]);
    res.json({
      llmUrl: llmUrl(), model: llmModel(), reachable: await isLlmReachable(),
      lookbackDays: Number(process.env.AI_ENRICHMENT_LOOKBACK_DAYS || 30),
      counts: Object.fromEntries(counts.rows.map((r) => [r.ai_status, r.n])), run: runState,
    });
  } catch (e) { next(e); }
};

export const runAiNow = async (req, res) => {
  if (runState.running) return res.status(409).json({ error: 'Elaborazione già in corso' });
  runEnrichment({ reason: 'manual' }); // in background; progresso via /ai/status
  res.status(202).json({ started: true });
};

export const reprocessRange = async (req, res) => {
  const { from, to } = req.body || {};
  const f = new Date(from), t = new Date(to);
  if (Number.isNaN(+f) || Number.isNaN(+t) || f > t) return res.status(400).json({ error: 'Intervallo date non valido' });
  if (runState.running) return res.status(409).json({ error: 'Elaborazione già in corso' });
  t.setDate(t.getDate() + 1);
  runEnrichment({ reason: 'reprocess', from: f, to: t, includeAll: true });
  res.status(202).json({ started: true });
};
