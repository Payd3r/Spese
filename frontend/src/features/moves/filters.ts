import { createStore } from '@/native/store';
import { getDateRangeFromPreset, type DatePreset, type SortOption } from '@/lib/transactionFilters';
import { type Move, isTransfer, needsReview, signed } from './model';

export type Kind = 'all' | 'expense' | 'income' | 'transfer';

export interface MoveFilters {
  kind: Kind;
  review: boolean;
  offline: boolean;
  datePreset: DatePreset;
  startDate: string;
  endDate: string;
  accountIds: number[];
  categoryIds: number[];
  tagIds: number[];
  minAmount: number | null;
  maxAmount: number | null;
  sortBy: SortOption;
}

export const EMPTY_FILTERS: MoveFilters = {
  kind: 'all', review: false, offline: false, datePreset: 'all', startDate: '', endDate: '',
  accountIds: [], categoryIds: [], tagIds: [], minAmount: null, maxAmount: null, sortBy: 'date_desc',
};

const KEY = 'moves.filters.v1';
function load(): MoveFilters {
  try { return { ...EMPTY_FILTERS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return EMPTY_FILTERS; }
}
export const filtersStore = createStore<MoveFilters>(load());
export function setFilters(p: Partial<MoveFilters> | ((f: MoveFilters) => MoveFilters)) {
  filtersStore.set(typeof p === 'function' ? p : (s) => ({ ...s, ...p }));
  try { localStorage.setItem(KEY, JSON.stringify(filtersStore.get())); } catch { /* quota */ }
}
export const resetFilters = () => setFilters(() => ({ ...EMPTY_FILTERS }));
export const useFilters = () => filtersStore.use();

export const PRESET_LABEL: Record<DatePreset, string> = {
  all: 'Sempre', yesterday: 'Ieri', last_week: 'Settimana scorsa', this_month: 'Questo mese',
  last_month: 'Mese scorso', this_year: 'Quest’anno', custom: 'Intervallo',
};
export const SORT_LABEL: Record<SortOption, string> = {
  date_desc: 'Più recenti', date_asc: 'Più vecchi', amount_desc: 'Importo decrescente', amount_asc: 'Importo crescente', title_asc: 'Titolo A-Z',
};

export function dateRange(f: MoveFilters) {
  if (f.datePreset === 'custom') return { startDate: f.startDate, endDate: f.endDate };
  return getDateRangeFromPreset(f.datePreset);
}

/** number of active non-quick filters (badge on the filter button) */
export function countActive(f: MoveFilters): number {
  return (f.datePreset !== 'all' ? 1 : 0) + (f.accountIds.length ? 1 : 0) + (f.categoryIds.length ? 1 : 0) + (f.tagIds.length ? 1 : 0)
    + (f.minAmount != null || f.maxAmount != null ? 1 : 0) + (f.offline ? 1 : 0) + (f.sortBy !== 'date_desc' ? 1 : 0)
    + (f.kind !== 'all' ? 1 : 0) + (f.review ? 1 : 0);
}

/** true when the server cannot apply every filter (list must scan pages) */
export function needsScan(f: MoveFilters): boolean {
  return f.kind === 'transfer' || f.review || f.offline || f.accountIds.length > 1 || f.categoryIds.length > 1 || f.tagIds.length > 1
    || f.minAmount != null || f.maxAmount != null || f.kind !== 'all';
}
export const isSortedByDate = (f: MoveFilters) => f.sortBy === 'date_desc' || f.sortBy === 'date_asc';

export function matches(m: Move, f: MoveFilters, search: string, tagNames: string[]): boolean {
  if (f.kind === 'transfer' && !isTransfer(m)) return false;
  if ((f.kind === 'expense' || f.kind === 'income') && (m.type !== f.kind || isTransfer(m))) return false;
  if (f.review && !needsReview(m)) return false;
  if (f.offline && !m.pending) return false;
  if (f.accountIds.length && !f.accountIds.includes(m.accountId) && !m.pending) return false;
  if (f.categoryIds.length && !f.categoryIds.includes(m.categoryId)) return false;
  if (tagNames.length && !tagNames.some((n) => m.tags.includes(n))) return false;
  const a = Math.abs(m.amount);
  if (f.minAmount != null && a < f.minAmount) return false;
  if (f.maxAmount != null && a > f.maxAmount) return false;
  const { startDate, endDate } = dateRange(f);
  if (startDate || endDate) {
    const d = m.transactionDate.slice(0, 10);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
  }
  const q = search.trim().toLowerCase();
  if (q) {
    const hay = `${m.title} ${m.note ?? ''} ${m.categoryName ?? ''} ${m.accountName ?? ''} ${m.tags.join(' ')}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function sortMoves(list: Move[], by: SortOption): Move[] {
  const out = [...list];
  const t = (m: Move) => new Date(m.transactionDate).getTime();
  switch (by) {
    case 'date_asc': return out.sort((a, b) => t(a) - t(b));
    case 'amount_desc': return out.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
    case 'amount_asc': return out.sort((a, b) => Math.abs(a.amount) - Math.abs(b.amount));
    case 'title_asc': return out.sort((a, b) => a.title.localeCompare(b.title, 'it'));
    default: return out.sort((a, b) => t(b) - t(a));
  }
}
export { signed };
