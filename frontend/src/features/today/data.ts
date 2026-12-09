import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toISODate } from '@/ui';

export type Period = 'day' | 'week' | 'month' | 'year';

export interface DashboardStats {
  currency: string;
  totalBalance: number;
  period: { name: Period; totalIncome: number; totalExpense: number; netIncome: number };
}
export interface TodayTx {
  id: number; title: string; amount: number; type: 'income' | 'expense';
  accountName?: string; accountCurrency?: string;
  categoryName?: string; categoryIcon?: string; categoryColor?: string; categoryExcludeFromTotals?: boolean;
  transactionDate: string; reviewStatus?: string | null; tags?: string[] | null;
}
export interface TodayAccount { id: number; name: string; icon?: string; currency: string; balance: number; kind?: 'liquidity' | 'investment' }
export interface Forecast { currency: string; liquidity: number; remainingRecurring: number; projected: number; upcoming: Array<{ id: number; title: string; amount: number; day: number }> }
export interface Pace { currency: string; day: number; current: number; average: number; ratio: number | null; status: 'green' | 'yellow' | 'red' | 'unknown'; monthsUsed: number }
export interface TodayLoan { id: number; title: string; amount: number; currency: string; totalRepaid?: number }
export interface HistoryPoint { date: string; liquidity: number }

const STALE = 30_000;
const monthStart = () => { const d = new Date(); return toISODate(new Date(d.getFullYear(), d.getMonth(), 1)); };

export function useDashboard(period: Period) {
  return useQuery({ queryKey: ['stats', 'dashboard', period], staleTime: STALE, placeholderData: keepPreviousData,
    queryFn: async () => (await api.stats.getDashboard(period, 'expense')).data as DashboardStats });
}
export function useRecent() {
  return useQuery({ queryKey: ['transactions', 'recent', 5], staleTime: STALE,
    queryFn: async () => ((await api.transactions.getAll({ limit: 5 })).data.transactions ?? []) as TodayTx[] });
}
export function useMonthTx() {
  const from = monthStart();
  return useQuery({ queryKey: ['transactions', 'month', from], staleTime: STALE,
    queryFn: async () => ((await api.transactions.getAll({ type: 'expense', startDate: from, limit: 500 })).data.transactions ?? []) as TodayTx[] });
}
export function useAccounts() {
  return useQuery({ queryKey: ['accounts'], staleTime: STALE,
    queryFn: async () => ((await api.accounts.getAll()).data.accounts ?? []) as TodayAccount[] });
}
export function useLiquidity() {
  return useQuery({ queryKey: ['wealth', 'overview'], staleTime: STALE,
    queryFn: async () => (await api.wealth.overview()).data as { currency: string; liquidity: number } });
}
export function useLiquidityHistory() {
  return useQuery({ queryKey: ['wealth', 'history', 30], staleTime: 5 * 60_000,
    queryFn: async () => { const d = (await api.wealth.history(30)).data; return (Array.isArray(d) ? d : []) as HistoryPoint[]; } });
}
export function useReviewCount() {
  return useQuery({ queryKey: ['ai', 'review', 'count'], staleTime: STALE,
    queryFn: async () => ((await api.ai.reviewCount()).data.count ?? 0) as number });
}
export function useForecast() {
  return useQuery({ queryKey: ['analytics', 'month-forecast'], staleTime: STALE,
    queryFn: async () => (await api.analytics.monthForecast()).data as Forecast });
}
export function usePace() {
  return useQuery({ queryKey: ['analytics', 'spending-pace'], staleTime: STALE,
    queryFn: async () => (await api.analytics.spendingPace()).data as Pace });
}
export function useActiveLoans() {
  return useQuery({ queryKey: ['loans', 'active'], staleTime: STALE,
    queryFn: async () => ((await api.loans.getAll({ status: 'active' })).data.loans ?? []) as TodayLoan[] });
}

const ROOTS = ['stats', 'transactions', 'accounts', 'wealth', 'analytics', 'ai', 'loans'];
export function useRefreshAll() {
  const qc = useQueryClient();
  return () => qc.refetchQueries({ predicate: q => ROOTS.includes(String(q.queryKey[0])), type: 'active' });
}
export function useInvalidateMoney() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ predicate: q => ROOTS.includes(String(q.queryKey[0])) });
}

const EXCLUDED = new Set(['Trasferimento', 'Prestito', 'Restituzione prestito']);
export interface CatAgg { name: string; icon?: string; color?: string; total: number }
export function aggregateCategories(txs: TodayTx[]): CatAgg[] {
  const m = new Map<string, CatAgg>();
  for (const t of txs) {
    if (t.type !== 'expense' || t.categoryExcludeFromTotals || EXCLUDED.has(t.categoryName ?? '')) continue;
    const k = t.categoryName ?? 'Altro';
    const e = m.get(k) ?? { name: k, icon: t.categoryIcon, color: t.categoryColor, total: 0 };
    e.total += t.amount; m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}
