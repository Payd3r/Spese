// Deterministic category/merchant lookup used at import time, before (and
// independently of) the optional LLM enrichment: saved merchant rules first,
// then the category the user most often assigned to the same merchant.

export function merchantKey(raw) {
  return String(raw || '').toLowerCase().replace(/[0-9]+/g, ' ').replace(/[^a-zà-ÿ]+/g, ' ').trim().replace(/\s+/g, ' ').slice(0, 60);
}

const NEUTRAL = ['Altro', 'Prestito', 'Restituzione prestito', 'Trasferimento'];

export async function loadCategorizer(client, userId) {
  const { rows: rules } = await client.query(
    `SELECT r.raw_key, r.merchant_name, r.category_id, c.type
     FROM merchant_rules r JOIN categories c ON c.id = r.category_id
     WHERE r.user_id = $1`, [userId]);
  const ruleByKey = new Map(rules.map((r) => [r.raw_key, r]));

  const { rows: history } = await client.query(
    `SELECT t.title, t.raw_description, t.category_id, t.type
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = $1 AND c.name <> ALL($2::text[]) AND COALESCE(c.exclude_from_totals, false) = false
       AND t.transaction_date > NOW() - INTERVAL '3 years'
       AND t.title NOT LIKE 'Chiusura prestito%'`, [userId, NEUTRAL]);
  const votes = new Map();
  for (const h of history) {
    const key = merchantKey(h.raw_description || h.title);
    if (key.length < 3) continue;
    const id = `${key}|${h.type}`;
    if (!votes.has(id)) votes.set(id, new Map());
    const m = votes.get(id);
    m.set(h.category_id, (m.get(h.category_id) || 0) + 1);
  }

  return function suggest({ type, title, note }) {
    const key = merchantKey([title, note].filter(Boolean).join(' ')) ;
    const keys = [merchantKey(title), key].filter((k) => k.length >= 3);
    for (const k of keys) {
      const rule = ruleByKey.get(k);
      if (rule && rule.type === type) return { categoryId: rule.category_id, merchant: rule.merchant_name, source: 'rule' };
    }
    for (const k of keys) {
      const m = votes.get(`${k}|${type}`);
      if (!m) continue;
      const total = [...m.values()].reduce((a, b) => a + b, 0);
      const [categoryId, count] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
      if (total >= 2 && count / total >= 0.6) return { categoryId, merchant: null, source: 'history' };
    }
    return null;
  };
}
