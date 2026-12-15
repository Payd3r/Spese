import { assignPairs, cents, dayNumber } from './matching.js';

function normalizeText(value) {
  return String(value || '')
    .replace(/[äÄ]/g, 'ae')
    .replace(/[öÖ]/g, 'oe')
    .replace(/[üÜ]/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function merchantName(value, card = false) {
  let text = normalizeText(value);
  if (card) {
    // A card payment must explicitly identify PayPal as intermediary.
    const match = text.match(/\bpaypal\b[\s*.:/-]*(.+)/);
    if (!match) return '';
    text = match[1].split(/\bcarta\b|\bdata operazione\b/)[0];
  }
  return text.replace(/[^a-z0-9]/g, '');
}

function sameMerchant(paypal, card) {
  const merchant = merchantName(paypal.title);
  const description = merchantName(card.title, true);
  if (!merchant || !description) return false;
  // Card descriptors commonly repeat the merchant and append its legal form
  // (e.g. "Paypal *parkos Parkos B.v"). Keep the suffix constrained so
  // similarly named merchants such as "musescoreother" do not match.
  if (merchant === description) return true;
  if (description.startsWith(merchant)) {
    if (merchant.length < 5) return false;
    const suffix = description.slice(merchant.length);
    return suffix.startsWith(merchant)
      || /^(?:bv|bvb|ltd|limited|llc|inc|gmbh|srl|spa|sa|oy|ab|plc)/.test(suffix);
  }
  // Card descriptors often truncate long merchant names or legal suffixes
  // (e.g. "Wiener Linien GmbH & Co KG" -> "PAYPAL *WIENERLINIE WI...",
  // "ÖBB-Personenverkehr AG" -> "PAYPAL *OEBB PV AG...").
  const firstToken = normalizeText(paypal.title).split(/[^a-z0-9]+/).find(Boolean) || '';
  if (firstToken.length >= 4 && description.startsWith(firstToken)) return true;
  // Booking.com is commonly reported as "Booking.com BV" by PayPal and
  // "Paypal *bookingcomb Booki" by the funding card. Require a long shared
  // prefix (at least 8 chars and 75% of the PayPal merchant) to avoid broad
  // matches on short/common names.
  let shared = 0;
  while (shared < merchant.length && shared < description.length
    && merchant[shared] === description[shared]) shared++;
  return shared >= 8 && shared / merchant.length >= 0.75;
}

function dateOnly(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function hasPayPalMarker(card) {
  return /\bpaypal\b/.test(normalizeText(card.title));
}

/**
 * Pair PayPal payments with the card/bank row that funded them.
 * - Same merchant (names normalised) and card amount <= PayPal amount, or
 * - exact same amount, card descriptor mentioning PayPal and booked within a
 *   few days (brand vs legal-entity names: "Foodora" / "Delivery Hero").
 * Equal payments are paired one-to-one minimising the date distance, so
 * recurring identical charges never collapse into one.
 */
export function findPayPalPairs(rows) {
  const paypal = rows.filter(t => /^paypal$/i.test(t.account_name) && t.source === 'banking' && t.type === 'expense'
    && !t.paypal_reduced);
  const cards = rows.filter(t => /^(revolut|fineco(?:bank)?)$/i.test(t.account_name)
    && t.type === 'expense' && !t.has_paypal_source && !t.paypal_funded);
  const edges = [];
  for (const payment of paypal) {
    for (const card of cards) {
      if (card.user_id !== payment.user_id || card.currency !== payment.currency) continue;
      const cardCents = cents(card.amount);
      const payCents = cents(payment.amount);
      if (cardCents <= 0 || cardCents > payCents) continue;
      if (cardCents !== payCents && payCents - cardCents < 50) continue;
      const delta = dayNumber(dateOnly(card.transaction_date)) - dayNumber(dateOnly(payment.transaction_date));
      if (Math.abs(delta) > 7) continue;
      let kind = null;
      if (sameMerchant(payment, card)) kind = 'merchant';
      else if (cardCents === payCents && hasPayPalMarker(card) && delta >= -1 && delta <= 6) kind = 'amount';
      if (!kind) continue;
      edges.push({ a: payment.id, b: card.id, cost: Math.abs(delta) + (kind === 'amount' ? 2 : 0), payment, card });
    }
  }
  const { pairs: chosen, unmatchedA } = assignPairs(edges);
  const pairs = chosen.map(e => ({ paypal: e.payment, card: e.card }));
  const ambiguous = [...unmatchedA].map(paypalId => ({
    paypalId,
    cardIds: edges.filter(e => e.a === paypalId).map(e => e.b),
  }));
  return { pairs, ambiguous };
}

export async function reconcilePayPalPayments(client, { userId = null, dateFrom, dateTo }) {
  // Also register new imports and manual expenses linked during this sync.
  await client.query(`INSERT INTO banking_transaction_sources
      (banking_account_uid, banking_entry_reference, transaction_id, account_name, snapshot)
    SELECT t.banking_account_uid, t.banking_entry_reference, t.id, a.name, to_jsonb(t)
    FROM transactions t JOIN accounts a ON a.id = t.account_id
    WHERE t.banking_account_uid IS NOT NULL AND t.banking_entry_reference IS NOT NULL
      AND ($1::uuid IS NULL OR t.user_id = $1)
    ON CONFLICT (banking_account_uid, banking_entry_reference) DO NOTHING`, [userId]);

  const { rows: rawRows } = await client.query(`SELECT t.*, a.name AS account_name, a.currency,
      EXISTS (SELECT 1 FROM banking_transaction_sources s
        WHERE s.transaction_id = t.id AND lower(s.account_name) = 'paypal') AS has_paypal_source,
      EXISTS (SELECT 1 FROM banking_paypal_funding f WHERE f.card_transaction_id = t.id) AS paypal_funded,
      EXISTS (SELECT 1 FROM banking_paypal_funding f WHERE f.paypal_transaction_id = t.id) AS paypal_reduced
    FROM transactions t JOIN accounts a ON a.id = t.account_id
    WHERE ($1::uuid IS NULL OR t.user_id = $1)
      AND t.transaction_date::date BETWEEN ($2::date - INTERVAL '7 day') AND ($3::date + INTERVAL '7 day')
      AND t.type = 'expense'
    ORDER BY t.id FOR UPDATE OF t`, [userId, dateFrom, dateTo]);
  // L'AI può normalizzare il titolo: il matching usa sempre la descrizione bancaria originale.
  const rows = rawRows.map((r) => (r.raw_description ? { ...r, title: r.raw_description } : r));
  const { pairs, ambiguous } = findPayPalPairs(rows);
  const merged = [];
  for (const { paypal, card } of pairs) {
    const isPartialFunding = cents(card.amount) < cents(paypal.amount);
    if (isPartialFunding) {
      // The purchase was paid partly with the card and partly with PayPal
      // balance. Keep both movements, each on the account the money really
      // left: the PayPal row shrinks to the balance part, the card row keeps
      // its amount. Together they equal the real total, so balances and
      // expense totals stay correct and neither source is re-imported.
      const remainder = ((cents(paypal.amount) - cents(card.amount)) / 100).toFixed(2);
      await client.query('INSERT INTO banking_paypal_funding (card_transaction_id, paypal_transaction_id) VALUES ($1, $2)', [card.id, paypal.id]);
      await client.query(`UPDATE transactions SET amount = $2,
          note = concat_ws(E'\n', NULLIF(note, ''), $3::text), updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`, [paypal.id, remainder,
        `Totale ${Number(paypal.amount).toFixed(2)} ${paypal.currency}: ${Number(card.amount).toFixed(2)} da ${card.account_name}, ${remainder} da saldo PayPal`]);
      await client.query(`UPDATE transactions t SET
          category_id = CASE WHEN c.name = 'Altro' AND pc.name <> 'Altro' THEN p.category_id ELSE t.category_id END,
          title = CASE WHEN t.ai_status <> 'completed' AND p.ai_status = 'completed' THEN p.title ELSE t.title END,
          note = concat_ws(E'\n', NULLIF(t.note, ''), $3::text), updated_at = CURRENT_TIMESTAMP
        FROM transactions p
        JOIN categories pc ON pc.id = p.category_id,
        categories c
        WHERE t.id = $1 AND p.id = $2 AND c.id = t.category_id`, [card.id, paypal.id,
        `Quota di un pagamento PayPal da ${Number(paypal.amount).toFixed(2)} ${paypal.currency}`]);
      merged.push({ paypalId: paypal.id, transactionId: card.id, account: card.account_name, amount: card.amount, split: true, paypalShare: remainder });
      continue;
    }
    // Preserve the original PayPal row, including its ID, in the source snapshot.
    await client.query(`UPDATE banking_transaction_sources SET transaction_id = $1 WHERE transaction_id = $2`, [card.id, paypal.id]);
    // Keep any category/note assigned by the user to the PayPal expense.
    await client.query(`UPDATE transactions card SET
        category_id = CASE WHEN COALESCE(c.name, 'Altro') = 'Altro' AND pc.name <> 'Altro'
          THEN p.category_id ELSE card.category_id END,
        note = CASE WHEN NULLIF(p.note, '') IS NOT NULL AND p.note IS DISTINCT FROM card.note
          THEN concat_ws(E'\n', NULLIF(card.note, ''), 'PayPal: ' || p.note) ELSE card.note END,
        updated_at = CURRENT_TIMESTAMP
      FROM transactions p
      LEFT JOIN categories pc ON pc.id = p.category_id,
      categories c
      WHERE card.id = $1 AND p.id = $2 AND c.id = card.category_id`, [card.id, paypal.id]);
    await client.query('DELETE FROM transactions WHERE id = $1', [paypal.id]);
    merged.push({ paypalId: paypal.id, transactionId: card.id, account: card.account_name, amount: paypal.amount });
  }
  return { merged, ambiguous };
}
