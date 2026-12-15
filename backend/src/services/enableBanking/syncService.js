import { createHash } from 'node:crypto';
import pool from '../../config/database.js';
import { fetchAllTransactions } from './client.js';
import { getAltroCategoryIds, parseBankingTransaction } from './parser.js';
import { reconcilePayPalPayments } from './paypalReconciliation.js';
import { assignPairs, findSplitCombination, pickManualCandidate } from './matching.js';
import { loadCategorizer } from './categorizer.js';
import { convertCurrency } from '../currencyService.js';
import { notifyNewBankingTransaction } from '../pushService.js';

const LINK_WINDOW_DAYS = 5;

function toDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return s.slice(0, 10);
}

function todayIsoRome() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function daysAgoIsoRome(days) {
  // days=0 → oggi (Europe/Rome)
  const parts = todayIsoRome().split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

const TRANSIENT_CODES = new Set([
  'ECONNABORTED', 'ETIMEDOUT', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN',
  'ASPSP_TIMEOUT', 'ASPSP_ERROR', 'ASPSP_RATE_LIMIT_EXCEEDED',
]);

/** Errors worth retrying later (bank slow/down, rate limit). */
export function isTransientBankError(err) {
  return TRANSIENT_CODES.has(err?.code) || [408, 429, 500, 502, 503, 504].includes(err?.status);
}

/** Errors meaning the consent is gone: the user must reconnect the bank. */
export function isConsentError(err) {
  const code = String(err?.code || '');
  return /(EXPIRED|CLOSED|REVOKED|INVALID).*SESSION|SESSION.*(EXPIRED|CLOSED|REVOKED|INVALID)|ACCESS_EXPIRED|CONSENT/i.test(code);
}

// Bank references are matched regardless of account_uid: uids change when a bank is reconnected.
async function findExistingByReference(client, userId, localAccountId, entryReference) {
  if (!entryReference) return null;
  const result = await client.query(
    `SELECT id FROM transactions
     WHERE user_id = $1 AND ((account_id = $2 AND banking_entry_reference = $3)
        OR id IN (SELECT s.transaction_id FROM banking_transaction_sources s
          WHERE s.banking_entry_reference = $3)
        OR id IN (SELECT p.transaction_id FROM banking_entry_parts p
          WHERE p.banking_entry_reference = $3))
     LIMIT 1`,
    [userId, localAccountId, entryReference]
  );
  return result.rows[0] || null;
}

async function isIgnored(client, userId, entryReference) {
  const r = await client.query(
    'SELECT 1 FROM banking_ignored_entries WHERE user_id = $1 AND banking_entry_reference = $2',
    [userId, entryReference]
  );
  return r.rows.length > 0;
}

async function addSource(client, accountUid, entryReference, transactionId) {
  await client.query(`INSERT INTO banking_transaction_sources
      (banking_account_uid, banking_entry_reference, transaction_id, account_name, snapshot)
    SELECT $1, $2, t.id, a.name, to_jsonb(t)
    FROM transactions t JOIN accounts a ON a.id = t.account_id
    WHERE t.id = $3
    ON CONFLICT (banking_account_uid, banking_entry_reference) DO UPDATE
      SET transaction_id = EXCLUDED.transaction_id`,
  [accountUid, entryReference, transactionId]);
}

const LINKABLE_SQL = `
  FROM transactions t JOIN categories c ON c.id = t.category_id
  WHERE t.user_id = $1 AND t.account_id = $2 AND t.type = $3
    AND t.source = 'manual' AND t.banking_entry_reference IS NULL
    AND t.title NOT LIKE 'Chiusura prestito%'
    AND NOT EXISTS (SELECT 1 FROM banking_entry_parts p WHERE p.transaction_id = t.id)
    AND t.transaction_date::date BETWEEN ($5::date - ${LINK_WINDOW_DAYS}) AND ($5::date + ${LINK_WINDOW_DAYS})`;

/**
 * Link a bank movement to manual transactions already recorded by the user:
 * a single entry with the same amount (closest date wins), or several entries
 * adding up to the amount (loan repayments often come as one transfer).
 */
async function linkToManual(client, userId, parsed, summary) {
  const date = toDateOnly(parsed.transactionDate);
  const exact = await client.query(
    `SELECT t.id, t.title, t.note, t.amount, t.transaction_date ${LINKABLE_SQL} AND t.amount = $4`,
    [userId, parsed.localAccountId, parsed.type, parsed.amount.toFixed(2), date]
  );
  const bank = { transactionDate: date, title: parsed.title, note: parsed.note };
  const single = pickManualCandidate(exact.rows, bank);
  if (single) {
    await client.query(
      `UPDATE transactions SET
         banking_entry_reference = $2,
         banking_account_uid = $3,
         raw_description = COALESCE(raw_description, $4),
         updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [single.id, parsed.entryReference, parsed.accountUid, parsed.title]
    );
    await addSource(client, parsed.accountUid, parsed.entryReference, single.id);
    summary.linked += 1;
    return true;
  }

  const loanCategory = parsed.type === 'income' ? 'Restituzione prestito' : 'Prestito';
  const pool = await client.query(
    `SELECT t.id, t.title, t.note, t.amount, t.transaction_date ${LINKABLE_SQL}
       AND t.amount < $4 AND c.name = $6 LIMIT 40`,
    [userId, parsed.localAccountId, parsed.type, parsed.amount.toFixed(2), date, loanCategory]
  );
  const combo = findSplitCombination(pool.rows, parsed.amount, bank);
  if (combo) {
    for (const part of combo) {
      await client.query(
        `INSERT INTO banking_entry_parts (banking_account_uid, banking_entry_reference, transaction_id)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [parsed.accountUid, parsed.entryReference, part.id]
      );
    }
    summary.linked += combo.length;
    summary.splitMatches.push({ entryReference: parsed.entryReference, amount: parsed.amount, transactionIds: combo.map((c) => c.id) });
    return true;
  }
  return false;
}

async function insertBankingTransaction(client, userId, parsed, suggestion, conversion) {
  const byRule = suggestion?.source === 'rule';
  const result = await client.query(
    `INSERT INTO transactions (
       user_id, account_id, category_id, amount, original_amount, original_currency,
       type, title, note, transaction_date, source, banking_entry_reference,
       banking_account_uid, raw_description, ai_status, review_status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'banking',$11,$12,$13,$14,$15)
     RETURNING id, title, amount, type, account_id, transaction_date`,
    [
      userId,
      parsed.localAccountId,
      suggestion?.categoryId || parsed.categoryId,
      conversion?.amount ?? parsed.amount,
      conversion ? parsed.amount : null,
      conversion ? parsed.currency : null,
      parsed.type,
      byRule && suggestion.merchant ? String(suggestion.merchant).slice(0, 255) : parsed.title,
      parsed.note,
      parsed.transactionDate,
      parsed.entryReference,
      parsed.accountUid,
      parsed.title,
      byRule ? 'completed' : 'pending',
      byRule ? 'pending_review' : null,
    ]
  );
  return result.rows[0];
}

/**
 * A manual expense typed in AFTER the bank movement was imported would be a
 * duplicate: fold the imported row into the manual one (keeps the user's
 * title/category/note, adopts the bank reference).
 */
async function linkLateManualEntries(client, { userId, dateFrom, dateTo }) {
  const { rows } = await client.query(
    `SELECT m.id AS mid, b.id AS bid, ABS(m.transaction_date::date - b.transaction_date::date) AS gap
     FROM transactions m
     JOIN transactions b ON b.user_id = m.user_id AND b.account_id = m.account_id
       AND b.type = m.type AND b.amount = m.amount
     WHERE m.source = 'manual' AND m.banking_entry_reference IS NULL
       AND b.source = 'banking' AND b.banking_entry_reference IS NOT NULL
       AND m.created_at > b.created_at
       AND m.title NOT LIKE 'Chiusura prestito%'
       AND NOT EXISTS (SELECT 1 FROM banking_entry_parts p WHERE p.transaction_id = m.id)
       AND ABS(m.transaction_date::date - b.transaction_date::date) <= 4
       AND b.transaction_date::date BETWEEN ($2::date - INTERVAL '7 day') AND ($3::date + INTERVAL '7 day')
       AND ($1::uuid IS NULL OR m.user_id = $1)`,
    [userId, dateFrom, dateTo]
  );
  if (!rows.length) return [];
  const { pairs } = assignPairs(rows.map((r) => ({ a: r.mid, b: r.bid, cost: Number(r.gap) })));
  const merged = [];
  for (const { a: manualId, b: bankId } of pairs) {
    const { rows: [bank] } = await client.query(
      'SELECT banking_entry_reference AS ref, banking_account_uid AS uid, COALESCE(raw_description, title) AS raw FROM transactions WHERE id = $1 FOR UPDATE',
      [bankId]
    );
    if (!bank) continue;
    await addSource(client, bank.uid, bank.ref, bankId);
    await client.query('UPDATE banking_transaction_sources SET transaction_id = $1 WHERE transaction_id = $2', [manualId, bankId]);
    await client.query('DELETE FROM transactions WHERE id = $1', [bankId]);
    await client.query(
      `UPDATE transactions SET banking_entry_reference = $2, banking_account_uid = $3,
         raw_description = COALESCE(raw_description, $4), updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [manualId, bank.ref, bank.uid, bank.raw]
    );
    merged.push({ manualId, removedBankId: bankId });
  }
  return merged;
}

/**
 * A bank transfer already imported as one row, while the user recorded it as
 * several manual loan entries adding up to the same amount (e.g. 12.00 =
 * 8.00 + 4.00 repayments): keep the user's entries, drop the imported row and
 * remember the bank reference so it is never imported again.
 */
async function linkLateSplitEntries(client, { userId, dateFrom, dateTo }) {
  const { rows: bankRows } = await client.query(
    `SELECT b.id, b.user_id, b.account_id, b.type, b.amount, b.title, b.note, b.transaction_date,
            b.banking_entry_reference AS ref, b.banking_account_uid AS uid
     FROM transactions b
     WHERE b.source = 'banking' AND b.banking_entry_reference IS NOT NULL
       AND b.transaction_date::date BETWEEN ($2::date - INTERVAL '7 day') AND ($3::date + INTERVAL '7 day')
       AND ($1::uuid IS NULL OR b.user_id = $1)
       AND (SELECT COUNT(DISTINCT s.banking_entry_reference) FROM banking_transaction_sources s WHERE s.transaction_id = b.id) <= 1
     ORDER BY b.id`,
    [userId, dateFrom, dateTo]
  );
  const merged = [];
  for (const b of bankRows) {
    const loanCategory = b.type === 'income' ? 'Restituzione prestito' : 'Prestito';
    const date = toDateOnly(b.transaction_date);
    const pool = await client.query(
      `SELECT t.id, t.title, t.note, t.amount, t.transaction_date
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = $1 AND t.account_id = $2 AND t.type = $3
         AND t.source = 'manual' AND t.banking_entry_reference IS NULL
         AND t.title NOT LIKE 'Chiusura prestito%'
         AND NOT EXISTS (SELECT 1 FROM banking_entry_parts p WHERE p.transaction_id = t.id)
         AND t.transaction_date::date BETWEEN ($5::date - ${LINK_WINDOW_DAYS}) AND ($5::date + ${LINK_WINDOW_DAYS})
         AND t.amount < $4 AND c.name = $6 LIMIT 40`,
      [b.user_id, b.account_id, b.type, Number(b.amount).toFixed(2), date, loanCategory]
    );
    const combo = findSplitCombination(pool.rows, Number(b.amount), { transactionDate: date, title: b.title, note: b.note });
    if (!combo) continue;
    for (const part of combo) {
      await client.query(
        `INSERT INTO banking_entry_parts (banking_account_uid, banking_entry_reference, transaction_id)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [b.uid, b.ref, part.id]);
    }
    await client.query('DELETE FROM transactions WHERE id = $1', [b.id]);
    merged.push({ removedBankId: b.id, amount: Number(b.amount), transactionIds: combo.map((p) => p.id) });
  }
  return merged;
}

/**
 * Sync banking transactions.
 * Recupera gli ultimi 30 giorni, inclusi movimenti contabilizzati in ritardo.
 */
export async function syncBankingTransactions({
  userId = null,
  lookbackDays = 30,
  dateFrom = null,
  dateTo = null,
  sendPush = true,
  createNew = true,
  linkExisting = true,
  strategy = 'default',
  fetchTransactions = fetchAllTransactions,
} = {}) {
  if (!Number.isInteger(lookbackDays) || lookbackDays < 0 || lookbackDays > 365) {
    throw new Error('lookbackDays deve essere un intero tra 0 e 365');
  }
  const client = await pool.connect();
  let locked = false;
  const summary = {
    sessions: 0,
    accounts: 0,
    fetched: 0,
    created: 0,
    linked: 0,
    skipped: 0,
    errors: [],
    transientErrors: 0,
    expiredSessions: [],
    createdTransactions: [],
    deduplicated: [],
    splitMatches: [],
    lateMerged: [],
    crossAccountReview: [],
    dateFrom: null,
    dateTo: null,
  };

  try {
    // Anche sync manuali e processi diversi condividono lo stesso lock.
    const lock = await client.query('SELECT pg_try_advisory_lock(731204, 1) AS locked');
    locked = lock.rows[0].locked;
    if (!locked) return { ...summary, skipped: true, reason: 'already_running' };
    const sessionParams = [];
    let sessionSql = `
      SELECT bs.*, bal.id AS link_id, bal.account_uid, bal.local_account_id,
             bal.identification_hash, bal.account_name, bal.currency AS link_currency,
             a.currency AS account_currency
      FROM banking_sessions bs
      JOIN banking_account_links bal ON bal.banking_session_id = bs.id
      LEFT JOIN accounts a ON a.id = bal.local_account_id
      WHERE bs.status = 'active'
        AND bal.local_account_id IS NOT NULL
    `;
    if (userId) {
      sessionParams.push(userId);
      sessionSql += ` AND bs.user_id = $${sessionParams.length}`;
    }
    sessionSql += ' ORDER BY bs.id, bal.id';

    const linksResult = await client.query(sessionSql, sessionParams);
    if (linksResult.rows.length === 0) {
      return { ...summary, message: 'Nessun conto bancario collegato' };
    }

    const bySession = new Map();
    for (const row of linksResult.rows) {
      // Il consenso è scaduto: segnalalo invece di fallire a ogni giro.
      if (row.valid_until && new Date(row.valid_until).getTime() < Date.now()) {
        if (!summary.expiredSessions.includes(row.id)) {
          summary.expiredSessions.push(row.id);
          await client.query(
            `UPDATE banking_sessions SET status = 'expired', last_sync_error = 'CONSENT_EXPIRED',
               updated_at = CURRENT_TIMESTAMP WHERE id = $1`, [row.id]);
        }
        continue;
      }
      if (!bySession.has(row.id)) {
        bySession.set(row.id, { session: row, links: [] });
        summary.sessions += 1;
      }
      bySession.get(row.id).links.push(row);
    }

    const from = dateFrom || daysAgoIsoRome(lookbackDays);
    const to = dateTo || todayIsoRome();
    summary.dateFrom = from;
    summary.dateTo = to;

    // Le banche rispondono con tempi molto diversi (Fineco può metterci minuti):
    // scarica tutti i conti in parallelo, poi elabora in sequenza.
    const allLinks = [...bySession.values()].flatMap(({ links }) => links);
    const fetched = new Map();
    await Promise.all(allLinks.map(async (link) => {
      try {
        fetched.set(link.link_id ?? link.account_uid, {
          rows: await fetchTransactions(link.account_uid, {
            dateFrom: from, dateTo: to, transactionStatus: 'BOOK', strategy,
          }),
        });
      } catch (error) {
        fetched.set(link.link_id ?? link.account_uid, { error });
      }
    }));

    for (const { session, links } of bySession.values()) {
      const categoryIds = await getAltroCategoryIds(client, session.user_id);
      const suggest = await loadCategorizer(client, session.user_id);
      const sessionErrors = new Set();
      let sessionOk = false;
      let consentLost = false;

      for (const link of links) {
        summary.accounts += 1;
        const result = fetched.get(link.link_id ?? link.account_uid);
        if (result.error) {
          const err = result.error;
          const message = err.code || err.message;
          sessionErrors.add(message);
          if (isTransientBankError(err)) summary.transientErrors += 1;
          if (isConsentError(err)) consentLost = true;
          summary.errors.push({
            sessionId: session.session_id,
            accountUid: link.account_uid,
            aspsp: session.aspsp_name,
            error: message,
            status: err.status,
            data: err.data,
          });
          console.error(`Banking sync error ${session.aspsp_name}/${link.account_uid}:`, message);
          continue;
        }
        try {
          const rawTransactions = result.rows;
          summary.fetched += rawTransactions.length;

          const occurrences = new Map();
          for (const raw of rawTransactions) {
            const parsed = parseBankingTransaction(raw, {
              localAccountId: link.local_account_id,
              accountUid: link.account_uid,
              categoryIds,
            });
            if (!parsed) {
              summary.skipped += 1;
              continue;
            }

            // Alcune banche non forniscono un ID: conserva una chiave stabile,
            // distinguendo anche più movimenti identici nella stessa risposta.
            if (!parsed.entryReference) {
              const fingerprint = createHash('sha256').update(JSON.stringify([
                parsed.transactionDate, parsed.type, parsed.amount, parsed.title, parsed.note,
              ])).digest('hex');
              const occurrence = (occurrences.get(fingerprint) || 0) + 1;
              occurrences.set(fingerprint, occurrence);
              parsed.entryReference = `fallback:${fingerprint}:${occurrence}`;
            }
            const txDate = toDateOnly(parsed.transactionDate);
            if (txDate && (txDate < from || txDate > to)) {
              summary.skipped += 1;
              continue;
            }

            await client.query('BEGIN');
            try {
              const byRef = await findExistingByReference(
                client,
                session.user_id,
                link.local_account_id,
                parsed.entryReference
              );
              if (byRef) {
                // Lo stesso movimento può comparire con altri account_uid (riconnessione,
                // più collegamenti): registra la fonte invece di crearne una copia.
                await addSource(client, link.account_uid, parsed.entryReference, byRef.id);
                summary.skipped += 1;
                await client.query('COMMIT');
                continue;
              }

              // Cancellato dall'utente: non reimportarlo ad ogni sync.
              if (await isIgnored(client, session.user_id, parsed.entryReference)) {
                summary.skipped += 1;
                await client.query('COMMIT');
                continue;
              }

              // Valuta diversa dal conto locale: converti e conserva l'originale.
              let conversion = null;
              if (parsed.currency && link.account_currency && parsed.currency !== link.account_currency) {
                conversion = { amount: await convertCurrency(parsed.amount, parsed.currency, link.account_currency) };
              }

              // Associa una spesa/entrata già inserita a mano (anche con titolo diverso).
              if (linkExisting && !conversion
                && await linkToManual(client, session.user_id, parsed, summary)) {
                await client.query('COMMIT');
                continue;
              }

              if (!createNew) {
                summary.skipped += 1;
                await client.query('COMMIT');
                continue;
              }

              const suggestion = suggest({ type: parsed.type, title: parsed.title, note: parsed.note });
              const created = await insertBankingTransaction(client, session.user_id, parsed, suggestion, conversion);
              summary.created += 1;
              summary.createdTransactions.push(created);
              await client.query('COMMIT');
            } catch (txErr) {
              await client.query('ROLLBACK');
              if (txErr.code === '23505') {
                summary.skipped += 1;
              } else {
                // Un movimento problematico non deve bloccare gli altri.
                console.error(`Banking import failed for ${parsed.entryReference}:`, txErr.message);
                summary.errors.push({
                  aspsp: session.aspsp_name,
                  entryReference: parsed.entryReference,
                  error: `IMPORT_FAILED: ${txErr.message}`,
                });
                sessionErrors.add('IMPORT_FAILED');
                summary.skipped += 1;
              }
            }
          }
          sessionOk = true;
        } catch (err) {
          const message = err.code || err.message;
          sessionErrors.add(message);
          summary.errors.push({ sessionId: session.session_id, accountUid: link.account_uid, aspsp: session.aspsp_name, error: message });
          console.error(`Banking sync error ${session.aspsp_name}/${link.account_uid}:`, message);
        }
      }

      if (consentLost && !sessionOk) summary.expiredSessions.push(session.id);
      await client.query(
        `UPDATE banking_sessions SET
           last_sync_at = CASE WHEN $3 THEN CURRENT_TIMESTAMP ELSE last_sync_at END,
           last_sync_error = $2,
           status = CASE WHEN $4 THEN 'expired' ELSE status END,
           updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [session.id, sessionErrors.size ? [...sessionErrors].join(', ').slice(0, 500) : null, sessionOk, consentLost && !sessionOk]
      );
    }

    if (createNew) {
      await client.query('BEGIN');
      let reconciliation;
      try {
        summary.lateMerged = [
          ...await linkLateManualEntries(client, { userId, dateFrom: from, dateTo: to }),
          ...await linkLateSplitEntries(client, { userId, dateFrom: from, dateTo: to }),
        ];
        reconciliation = await reconcilePayPalPayments(client, { userId, dateFrom: from, dateTo: to });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
      summary.deduplicated = reconciliation.merged;
      summary.crossAccountReview = reconciliation.ambiguous;
      const gone = new Set([
        ...summary.lateMerged.map(m => m.removedBankId),
        ...reconciliation.merged.filter(m => !m.split).map(m => m.paypalId),
      ]);
      const alreadyKnown = new Set(reconciliation.merged.map(m => m.transactionId));
      const newlyCreated = new Set(summary.createdTransactions.map(t => t.id));
      summary.createdTransactions = summary.createdTransactions.filter(t => !gone.has(t.id));
      summary.created = summary.createdTransactions.length;
      // Notify once, after reconciliation; attaching a second source is not a new expense.
      if (sendPush) {
        for (const transaction of summary.createdTransactions) {
          if (alreadyKnown.has(transaction.id) && !newlyCreated.has(transaction.id)) continue;
          try {
            // The transaction belongs to this user, including scheduled multi-user syncs.
            const owner = await client.query('SELECT user_id FROM transactions WHERE id = $1', [transaction.id]);
            await notifyNewBankingTransaction(owner.rows[0].user_id, transaction);
          } catch (pushErr) {
            console.error('Push after banking insert failed:', pushErr.message);
          }
        }
      }
    }
    return summary;
  } finally {
    try {
      if (locked) await client.query('SELECT pg_advisory_unlock(731204, 1)');
    } finally {
      client.release();
    }
  }
}
