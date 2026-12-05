import pool from '../../config/database.js';
import { chatJson, isLlmReachable } from './ollamaClient.js';
import { getSettings } from '../settings.js';

const BATCH = 12;
export const DEFAULT_TAGS = ['viaggio-vienna'];

// Indizi semantici per il modello: il solo nome del tag non basta.
const TAG_HINTS = {
  'viaggio-vienna': 'spese sostenute durante il viaggio a Vienna/Austria (trasporti Wiener Linien, ÖBB, ristoranti, musei, hotel, negozi a Vienna o in Austria)',
};

export const runState = { running: false, startedAt: null, finishedAt: null, total: 0, done: 0, failed: 0, reason: null, lastResult: null };

export function normalizeTagName(name) {
  return String(name || '').trim().replace(/^#+/, '').toLowerCase().slice(0, 50);
}

export async function ensureDefaultTags(userId) {
  for (const t of DEFAULT_TAGS) {
    await pool.query('INSERT INTO tags (user_id, name) VALUES ($1,$2) ON CONFLICT DO NOTHING', [userId, t]);
  }
}

/** Chiave stabile per la cache esercenti: minuscolo, senza numeri/simboli, max 60 caratteri. */
export function merchantKey(raw) {
  return String(raw || '').toLowerCase().replace(/[0-9]+/g, ' ').replace(/[^a-zà-ÿ]+/g, ' ').trim().replace(/\s+/g, ' ').slice(0, 60);
}

function buildSchema(categoryIds, tagNames) {
  return {
    type: 'object',
    properties: {
      results: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            merchant: { type: 'string' },
            category_id: { type: 'integer', enum: categoryIds },
            tags: { type: 'array', maxItems: 2, items: { type: 'string', enum: tagNames } },
            new_tag_suggestion: { type: 'string' },
          },
          required: ['id', 'merchant', 'category_id', 'tags'],
        },
      },
    },
    required: ['results'],
  };
}

const SYSTEM = `Sei un assistente che normalizza movimenti bancari italiani.
Per ogni movimento: 1) "merchant" = nome commerciale pulito e leggibile (es. "PAYPAL *WIENERLINIE WI..." -> "Wiener Linien"), senza codici, numeri di carta o date;
2) "category_id" = SOLO uno degli id categoria forniti, coerente col tipo (income/expense) del movimento;
3) "tags" = da 0 a 2 tag SOLO tra quelli forniti, usando il campo "significato" quando presente (lista vuota se nessuno è davvero pertinente: nel dubbio NON assegnare);
4) "new_tag_suggestion" = opzionale, solo se un nuovo tag è fortemente pertinente. Rispondi solo con JSON.`;

async function loadContext(userId) {
  await ensureDefaultTags(userId);
  const cats = (await pool.query(
    `SELECT id, name, type FROM categories
     WHERE (user_id = $1 OR user_id IS NULL) AND COALESCE(exclude_from_totals,false) = false
       AND name NOT IN ('Trasferimento','Prestito','Restituzione prestito') ORDER BY type, name`, [userId])).rows;
  const tags = (await pool.query('SELECT id, name FROM tags WHERE user_id=$1 ORDER BY name', [userId])).rows;
  return { cats, tags };
}

async function setTags(client, txId, tagIds) {
  await client.query('DELETE FROM transaction_tags WHERE transaction_id=$1', [txId]);
  for (const id of tagIds) {
    await client.query('INSERT INTO transaction_tags (transaction_id, tag_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [txId, id]);
  }
}

async function applyResult(tx, { merchant, categoryId, tagIds }, { saveRule = true } = {}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const raw = tx.raw_description || tx.title;
    await client.query(
      `UPDATE transactions SET raw_description = $2, title = $3, category_id = COALESCE($4, category_id),
         ai_status='completed', ai_processed_at=NOW(), ai_error=NULL, review_status='pending_review'
       WHERE id = $1`, [tx.id, raw, String(merchant).slice(0, 255) || tx.title, categoryId]);
    await setTags(client, tx.id, tagIds);
    if (saveRule) {
      const key = merchantKey(raw);
      if (key.length >= 3) {
        await client.query(
          `INSERT INTO merchant_rules (user_id, raw_key, merchant_name, category_id, tag_ids)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (user_id, raw_key) DO NOTHING`, [tx.user_id, key, String(merchant).slice(0, 255), categoryId, tagIds]);
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK'); throw e;
  } finally { client.release(); }
}

async function markFailed(ids, message) {
  if (!ids.length) return;
  await pool.query(`UPDATE transactions SET ai_status='failed', ai_processed_at=NOW(), ai_error=$2 WHERE id = ANY($1::int[])`,
    [ids, String(message).slice(0, 500)]);
}

async function processUser(userId, { dateFrom, dateTo, statuses }) {
  const { cats, tags } = await loadContext(userId);
  const catById = new Map(cats.map((c) => [c.id, c]));
  const tagByName = new Map(tags.map((t) => [t.name, t.id]));

  // I giroconti/prestiti non vanno elaborati dall'AI.
  await pool.query(
    `UPDATE transactions t SET ai_status='skipped' FROM categories c
     WHERE c.id=t.category_id AND t.user_id=$1 AND t.ai_status = ANY($2::text[])
       AND (COALESCE(c.exclude_from_totals,false) OR c.name IN ('Trasferimento','Prestito','Restituzione prestito'))`,
    [userId, statuses]);

  const { rows: txs } = await pool.query(
    `SELECT t.id, t.user_id, t.title, t.raw_description, t.note, t.amount, t.type, a.name AS account_name
     FROM transactions t JOIN accounts a ON a.id=t.account_id
     WHERE t.user_id=$1 AND t.ai_status = ANY($4::text[])
       AND t.source = 'banking' AND COALESCE(t.review_status,'') <> 'reviewed'
       AND t.transaction_date >= $2 AND t.transaction_date < $3
     ORDER BY t.transaction_date DESC`, [userId, dateFrom, dateTo, statuses]);
  runState.total += txs.length;

  const { rows: rules } = await pool.query('SELECT * FROM merchant_rules WHERE user_id=$1', [userId]);
  const ruleByKey = new Map(rules.map((r) => [r.raw_key, r]));

  const toLlm = [];
  for (const tx of txs) {
    const rule = ruleByKey.get(merchantKey(tx.raw_description || tx.title));
    const cat = rule?.category_id ? catById.get(rule.category_id) : null;
    if (rule && cat && cat.type === tx.type) {
      await applyResult(tx, { merchant: rule.merchant_name, categoryId: rule.category_id, tagIds: rule.tag_ids || [] }, { saveRule: false });
      await pool.query('UPDATE merchant_rules SET hits = hits + 1 WHERE id=$1', [rule.id]);
      runState.done += 1;
    } else toLlm.push(tx);
  }

  const schema = buildSchema(cats.map((c) => c.id), tags.map((t) => t.name));
  const suggested = new Set();
  for (let i = 0; i < toLlm.length; i += BATCH) {
    const batch = toLlm.slice(i, i + BATCH);
    const user = JSON.stringify({
      categorie: cats.map((c) => ({ id: c.id, nome: c.name, tipo: c.type })),
      tag: tags.map((t) => (TAG_HINTS[t.name] ? { nome: t.name, significato: TAG_HINTS[t.name] } : t.name)),
      movimenti: batch.map((t) => ({ id: t.id, descrizione: t.raw_description || t.title, importo: Number(t.amount), tipo: t.type, conto: t.account_name })),
    });
    let parsed;
    try {
      parsed = await chatJson({ system: SYSTEM, user, schema });
    } catch (e) {
      await markFailed(batch.map((t) => t.id), `LLM: ${e.message}`);
      runState.failed += batch.length;
      continue;
    }
    const byId = new Map((parsed.results || []).map((r) => [r.id, r]));
    for (const tx of batch) {
      const r = byId.get(tx.id);
      const cat = r && catById.get(r.category_id);
      if (!r || !r.merchant || !cat || cat.type !== tx.type) {
        await markFailed([tx.id], 'Risposta LLM incompleta o categoria incoerente');
        runState.failed += 1; continue;
      }
      const tagIds = [...new Set((r.tags || []).map((n) => tagByName.get(normalizeTagName(n))).filter(Boolean))].slice(0, 2);
      if (r.new_tag_suggestion) suggested.add(normalizeTagName(r.new_tag_suggestion));
      try {
        await applyResult(tx, { merchant: r.merchant.trim(), categoryId: r.category_id, tagIds });
        runState.done += 1;
      } catch (e) {
        await markFailed([tx.id], e.message); runState.failed += 1;
      }
    }
  }
  return [...suggested].filter((n) => n && !tagByName.has(n));
}

/**
 * Esegue un batch AI. mode 'auto': pending/failed negli ultimi N giorni.
 * mode 'range': intervallo date esplicito, include anche completed/skipped (riprocessamento storico).
 */
export async function runEnrichment({ reason = 'cron', from = null, to = null, includeAll = false } = {}) {
  if (runState.running) return { skipped: true, reason: 'already_running' };
  runState.running = true;
  Object.assign(runState, { startedAt: new Date().toISOString(), finishedAt: null, total: 0, done: 0, failed: 0, reason });
  try {
    if (!(await isLlmReachable())) {
      console.log(`🤖 AI worker (${reason}): workstation LLM non raggiungibile, riprovo al prossimo giro`);
      return (runState.lastResult = { skipped: true, reason: 'llm_unreachable' });
    }
    const { rows: users } = await pool.query('SELECT id FROM users');
    const suggestions = [];
    for (const u of users) {
      const s = await getSettings(u.id);
      const lookback = Number(s.ai_lookback_days || process.env.AI_ENRICHMENT_LOOKBACK_DAYS || 30);
      const dateTo = to ? new Date(to) : new Date(Date.now() + 86400000);
      const dateFrom = from ? new Date(from) : new Date(Date.now() - lookback * 86400000);
      const statuses = includeAll ? ['pending', 'failed', 'completed', 'skipped'] : ['pending', 'failed'];
      suggestions.push(...await processUser(u.id, { dateFrom, dateTo, statuses }));
    }
    const result = { total: runState.total, done: runState.done, failed: runState.failed, suggestedTags: [...new Set(suggestions)] };
    console.log(`🤖 AI worker (${reason}) completato`, result);
    return (runState.lastResult = result);
  } catch (e) {
    console.error('🤖 AI worker errore:', e.message);
    return (runState.lastResult = { error: e.message });
  } finally {
    runState.running = false; runState.finishedAt = new Date().toISOString();
  }
}
