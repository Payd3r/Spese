import { toISODate } from '@/ui';

export type PeriodKind = 'month' | 'quarter' | 'year';

export interface Tx {
  id: number;
  type: 'income' | 'expense';
  title: string;
  amount: number;
  transactionDate: string;
  categoryId: number;
  categoryName?: string;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  categoryExcludeFromTotals?: boolean;
  tags?: string[] | null;
}

export interface Range { start: Date; end: Date; startStr: string; endStr: string; label: string }

const mk = (start: Date, end: Date, label: string): Range => ({ start, end, startStr: toISODate(start), endStr: toISODate(end), label });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** offset 0 = current period, -1 = previous, ... */
export function periodRange(kind: PeriodKind, offset: number, now = new Date()): Range {
  const y = now.getFullYear(), m = now.getMonth();
  if (kind === 'month') {
    const s = new Date(y, m + offset, 1);
    return mk(s, new Date(s.getFullYear(), s.getMonth() + 1, 0), cap(new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' }).format(s)));
  }
  if (kind === 'quarter') {
    const s = new Date(y, Math.floor(m / 3) * 3 + offset * 3, 1);
    return mk(s, new Date(s.getFullYear(), s.getMonth() + 3, 0), `T${Math.floor(s.getMonth() / 3) + 1} ${s.getFullYear()}`);
  }
  const s = new Date(y + offset, 0, 1);
  return mk(s, new Date(s.getFullYear(), 11, 31), String(s.getFullYear()));
}

export const MONTH_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

const EXCLUDED_NAMES = new Set(['Trasferimento', 'Prestito', 'Restituzione prestito']);
export const counted = (t: Tx) => !t.categoryExcludeFromTotals && !EXCLUDED_NAMES.has(t.categoryName ?? '');

export const dayKey = (t: Tx) => toISODate(new Date(t.transactionDate));

export interface Totals { income: number; expense: number; net: number; rate: number | null }
export function totalsOf(txs: Tx[]): Totals {
  let income = 0, expense = 0;
  for (const t of txs) { if (t.type === 'income') income += t.amount; else expense += t.amount; }
  return { income, expense, net: income - expense, rate: income > 0 ? (income - expense) / income : null };
}

export function between(txs: Tx[], start: string, end: string) {
  return txs.filter((t) => { const k = dayKey(t); return k >= start && k <= end; });
}

export interface CatRow { id: number; name: string; icon?: string | null; color?: string | null; amount: number; prev: number; share: number; delta: number | null }
export function categoryRows(cur: Tx[], prev: Tx[]): CatRow[] {
  const sum = (list: Tx[]) => {
    const m = new Map<number, { amount: number; t: Tx }>();
    for (const t of list) { const e = m.get(t.categoryId); if (e) e.amount += t.amount; else m.set(t.categoryId, { amount: t.amount, t }); }
    return m;
  };
  const c = sum(cur), p = sum(prev);
  const total = [...c.values()].reduce((n, e) => n + e.amount, 0);
  return [...c.entries()].map(([id, e]) => {
    const pv = p.get(id)?.amount ?? 0;
    return { id, name: e.t.categoryName ?? 'Senza categoria', icon: e.t.categoryIcon, color: e.t.categoryColor, amount: e.amount, prev: pv, share: total ? e.amount / total : 0, delta: pv > 0 ? (e.amount - pv) / pv : null };
  }).sort((a, b) => b.amount - a.amount);
}

export interface MonthBucket { label: string; income: number; expense: number; key: string }
/** Monthly buckets: month -> 6 months ending there, quarter -> its 3 months, year -> 12 months. */
export function monthBuckets(txs: Tx[], kind: PeriodKind, range: Range): MonthBucket[] {
  const n = kind === 'month' ? 6 : kind === 'quarter' ? 3 : 12;
  const first = kind === 'month' ? new Date(range.start.getFullYear(), range.start.getMonth() - 5, 1) : range.start;
  const out: MonthBucket[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(first.getFullYear(), first.getMonth() + i, 1);
    out.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: MONTH_SHORT[d.getMonth()], income: 0, expense: 0 });
  }
  const idx = new Map(out.map((b, i) => [b.key, i]));
  for (const t of txs) {
    const d = new Date(t.transactionDate);
    const i = idx.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (i == null) continue;
    if (t.type === 'income') out[i].income += t.amount; else out[i].expense += t.amount;
  }
  return out;
}

/** Top-N by title (normalised) among expenses. */
export function topMerchants(expenses: Tx[], n = 5) {
  const m = new Map<string, { name: string; amount: number; count: number }>();
  for (const t of expenses) {
    const k = t.title.trim().toLowerCase();
    const e = m.get(k);
    if (e) { e.amount += t.amount; e.count++; } else m.set(k, { name: t.title.trim(), amount: t.amount, count: 1 });
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount).slice(0, n);
}

export function topTags(expenses: Tx[], n = 5) {
  const m = new Map<string, { name: string; amount: number; count: number }>();
  for (const t of expenses) for (const g of t.tags ?? []) {
    const e = m.get(g);
    if (e) { e.amount += t.amount; e.count++; } else m.set(g, { name: g, amount: t.amount, count: 1 });
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount).slice(0, n);
}

/** Column-major heatmap (7 rows, Monday first): one cell per day, null padding. */
export function dayHeatmap(expenses: Tx[], range: Range) {
  const per = new Map<string, number>();
  for (const t of expenses) { const k = dayKey(t); per.set(k, (per.get(k) ?? 0) + t.amount); }
  const values: Array<number | null> = [];
  const titles: string[] = [];
  const lead = (range.start.getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) { values.push(null); titles.push(''); }
  const today = toISODate(new Date());
  for (let d = new Date(range.start); d <= range.end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const k = toISODate(d);
    values.push(k > today ? null : (per.get(k) ?? 0));
    titles.push(`${k}: ${(per.get(k) ?? 0).toFixed(2)}`);
  }
  while (values.length % 7) { values.push(null); titles.push(''); }
  return { values, titles, active: [...per.values()].filter((v) => v > 0).length };
}

export function movesQuery(o: { categoryId?: number; startDate?: string; endDate?: string; type?: 'income' | 'expense' }) {
  const q = new URLSearchParams();
  if (o.categoryId != null) q.set('categoryId', String(o.categoryId));
  if (o.startDate) q.set('startDate', o.startDate);
  if (o.endDate) q.set('endDate', o.endDate);
  if (o.type) q.set('type', o.type);
  return q.toString();
}
