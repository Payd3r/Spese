// Pure helpers used by the banking sync to link bank movements to existing
// transactions without creating duplicates. No database access here.

export const cents = (value) => Math.round(Number(value) * 100);

export function dayNumber(value) {
  const s = value instanceof Date ? value.toISOString() : String(value);
  return Math.floor(Date.parse(`${s.slice(0, 10)}T00:00:00Z`) / 86400000);
}

export function normalizeWords(value) {
  return String(value || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** 0..1 overlap of the words of two descriptions (used only to break ties). */
export function similarity(a, b) {
  const wa = new Set(normalizeWords(a).split(' ').filter((w) => w.length > 2));
  const wb = new Set(normalizeWords(b).split(' ').filter((w) => w.length > 2));
  if (!wa.size || !wb.size) return 0;
  let common = 0;
  for (const w of wa) if (wb.has(w)) common++;
  return common / Math.min(wa.size, wb.size);
}

/**
 * Pick the manual transaction a bank movement refers to. Candidates have the
 * same account/type/amount already; the closest date wins and a similar title
 * breaks ties, so equal repayments never block the import.
 */
export function pickManualCandidate(candidates, bank) {
  let best = null;
  for (const c of candidates) {
    const distance = Math.abs(dayNumber(c.transaction_date) - dayNumber(bank.transactionDate));
    const sim = Math.max(
      similarity(`${c.title} ${c.note || ''}`, bank.title),
      similarity(`${c.title} ${c.note || ''}`, bank.note || ''),
    );
    const score = distance * 10 - sim * 9;
    if (!best || score < best.score) best = { candidate: c, score };
  }
  return best ? best.candidate : null;
}

/**
 * Find 2..4 manual transactions whose amounts add up exactly to a bank amount
 * (one transfer settling several split entries). Deterministic, bounded search.
 */
export function findSplitCombination(candidates, targetAmount, bank, { maxParts = 4, maxPool = 14 } = {}) {
  const target = cents(targetAmount);
  const pool = candidates
    .filter((c) => cents(c.amount) > 0 && cents(c.amount) < target)
    .map((c) => ({ c, distance: Math.abs(dayNumber(c.transaction_date) - dayNumber(bank.transactionDate)) }))
    .sort((a, b) => a.distance - b.distance || a.c.id - b.c.id)
    .slice(0, maxPool);
  let best = null;
  const walk = (start, picked, sum) => {
    if (sum === target && picked.length >= 2) {
      const cost = picked.reduce((t, p) => t + p.distance, 0) + picked.length;
      if (!best || cost < best.cost) best = { cost, items: picked.map((p) => p.c) };
      return;
    }
    if (picked.length >= maxParts || sum >= target) return;
    for (let i = start; i < pool.length; i++) {
      walk(i + 1, [...picked, pool[i]], sum + cents(pool[i].c.amount));
    }
  };
  walk(0, [], 0);
  return best ? best.items : null;
}

/**
 * Maximum matching with minimum total cost between two sets.
 * `edges` is [{ a, b, cost }] (a/b are ids). Components are small in practice,
 * so each is solved exactly; larger ones fall back to a greedy pass.
 * Returns { pairs: [{a,b,cost}], unmatchedA: Set, ambiguousA: Set }.
 */
export function assignPairs(edges) {
  const byA = new Map();
  const byB = new Map();
  for (const e of edges) {
    if (!byA.has(e.a)) byA.set(e.a, []);
    if (!byB.has(e.b)) byB.set(e.b, []);
    byA.get(e.a).push(e);
    byB.get(e.b).push(e);
  }
  const seenA = new Set();
  const pairs = [];
  const unmatchedA = new Set();
  for (const startA of byA.keys()) {
    if (seenA.has(startA)) continue;
    const compA = new Set([startA]);
    const compB = new Set();
    const queue = [startA];
    seenA.add(startA);
    while (queue.length) {
      const a = queue.pop();
      for (const e of byA.get(a)) {
        if (compB.has(e.b)) continue;
        compB.add(e.b);
        for (const e2 of byB.get(e.b)) {
          if (!compA.has(e2.a)) { compA.add(e2.a); seenA.add(e2.a); queue.push(e2.a); }
        }
      }
    }
    const listA = [...compA];
    let best = { count: -1, cost: Infinity, chosen: [] };
    if (listA.length <= 8) {
      const used = new Set();
      const rec = (i, count, cost, chosen) => {
        if (i === listA.length) {
          if (count > best.count || (count === best.count && cost < best.cost)) best = { count, cost, chosen: [...chosen] };
          return;
        }
        rec(i + 1, count, cost, chosen); // leave unmatched
        for (const e of byA.get(listA[i])) {
          if (used.has(e.b)) continue;
          used.add(e.b); chosen.push(e);
          rec(i + 1, count + 1, cost + e.cost, chosen);
          chosen.pop(); used.delete(e.b);
        }
      };
      rec(0, 0, 0, []);
    } else {
      const usedA = new Set(); const usedB = new Set(); const chosen = [];
      for (const e of listA.flatMap((a) => byA.get(a)).sort((x, y) => x.cost - y.cost)) {
        if (usedA.has(e.a) || usedB.has(e.b)) continue;
        usedA.add(e.a); usedB.add(e.b); chosen.push(e);
      }
      best = { chosen };
    }
    const matchedA = new Set(best.chosen.map((e) => e.a));
    pairs.push(...best.chosen);
    for (const a of listA) if (!matchedA.has(a)) unmatchedA.add(a);
  }
  return { pairs, unmatchedA };
}
