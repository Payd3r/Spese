const toISODate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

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
  accountCurrency?: string;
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

export const dayKey = (t: Tx) => toISODate(new Date(t.transactionDate));

/** Forma di /analytics/summary (valuta base, esclusioni standard già applicate dal backend). */
export interface SummaryCat { id: number; name: string; icon?: string | null; color?: string | null; amount: number; share: number }
export interface Summary {
  currency: string; start: string; end: string;
  totals: { income: number; expense: number; net: number; savingsRate: number | null };
  categories: SummaryCat[];
  monthly: Array<{ key: string; income: number; expense: number }>;
  daily: Array<{ date: string; amount: number }>;
  merchants: Array<{ name: string; amount: number; count: number }>;
  tags: Array<{ name: string; amount: number; count: number }>;
}

export interface CatRow { id: number; name: string; icon?: string | null; color?: string | null; amount: number; prev: number; share: number; delta: number | null }
/** Righe categoria con variazione vs periodo precedente; delta = null se prima non c'era spesa (mai Infinity). */
export function categoryRows(cur: SummaryCat[], prev: SummaryCat[]): CatRow[] {
  const p = new Map(prev.map((c) => [c.id, c.amount]));
  return cur.map((c) => {
    const pv = p.get(c.id) ?? 0;
    return { id: c.id, name: c.name, icon: c.icon, color: c.color, amount: c.amount, prev: pv, share: c.share, delta: pv > 0 ? (c.amount - pv) / pv : null };
  }).sort((a, b) => b.amount - a.amount);
}

export interface MonthBucket { label: string; income: number; expense: number; key: string }
/** Barre mensili: mese -> 6 mesi che terminano lì, trimestre -> i suoi 3 mesi, anno -> 12 mesi. Mesi senza dati = 0. */
export function monthBuckets(monthly: Summary['monthly'], kind: PeriodKind, range: Range): MonthBucket[] {
  const n = kind === 'month' ? 6 : kind === 'quarter' ? 3 : 12;
  const first = kind === 'month' ? new Date(range.start.getFullYear(), range.start.getMonth() - 5, 1) : range.start;
  const by = new Map(monthly.map((m) => [m.key, m]));
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(first.getFullYear(), first.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const m = by.get(key);
    return { key, label: MONTH_SHORT[d.getMonth()], income: m?.income ?? 0, expense: m?.expense ?? 0 };
  });
}

/** Inizio delle barre mensili da richiedere al backend per un dato periodo. */
export function barsStart(kind: PeriodKind, range: Range) {
  return kind === 'month' ? new Date(range.start.getFullYear(), range.start.getMonth() - 5, 1) : range.start;
}

/** Column-major heatmap (7 righe, lunedì per primo): una cella per giorno, null = fuori periodo o futuro. */
export function dayHeatmap(daily: Summary['daily'], range: Range, today = toISODate(new Date())) {
  const per = new Map(daily.map((d) => [d.date, d.amount]));
  const values: Array<number | null> = [];
  const titles: string[] = [];
  const lead = (range.start.getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) { values.push(null); titles.push(''); }
  for (let d = new Date(range.start); d <= range.end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const k = toISODate(d);
    values.push(k > today ? null : (per.get(k) ?? 0));
    titles.push(`${k}: ${(per.get(k) ?? 0).toFixed(2)}`);
  }
  while (values.length % 7) { values.push(null); titles.push(''); }
  return { values, titles, active: daily.filter((d) => d.amount > 0 && d.date >= range.startStr && d.date <= range.endStr).length };
}

export function movesQuery(o: { categoryId?: number; startDate?: string; endDate?: string; type?: 'income' | 'expense' }) {
  const q = new URLSearchParams();
  if (o.categoryId != null) q.set('categoryId', String(o.categoryId));
  if (o.startDate) q.set('startDate', o.startDate);
  if (o.endDate) q.set('endDate', o.endDate);
  if (o.type) q.set('type', o.type);
  return q.toString();
}
