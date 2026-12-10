import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { periodBounds, type Period } from '@/features/metrics/calc';

export type { Period };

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

export interface SummaryCategory { id: number; name: string; icon?: string | null; color?: string | null; amount: number; share: number }
export interface Summary {
  currency: string; start: string; end: string;
  totals: { income: number; expense: number; net: number; savingsRate: number | null };
  categories: SummaryCategory[];
  daily?: Array<{ date: string; amount: number }>;
}
/** Fonte unica per spese/entrate/netto/categorie: /analytics/summary (valuta base, esclusioni standard, intervallo di calendario). */
export function useSummary(period: Period) {
  const b = periodBounds(period);
  return useQuery({ queryKey: ['analytics', 'summary', b.start, b.end], staleTime: STALE, placeholderData: keepPreviousData,
    queryFn: async () => (await api.analytics.summary(b.start, b.end)).data as Summary });
}
/** Same cache entry as useSummary for identical bounds; used for the previous-month comparison line. */
export function useSummaryRange(start: string, end: string, enabled = true) {
  return useQuery({ queryKey: ['analytics', 'summary', start, end], staleTime: 5 * 60_000, enabled,
    queryFn: async () => (await api.analytics.summary(start, end)).data as Summary });
}
export function useRecent() {
  return useQuery({ queryKey: ['transactions', 'recent', 5], staleTime: STALE,
    queryFn: async () => ((await api.transactions.getAll({ limit: 5 })).data.transactions ?? []) as TodayTx[] });
}
export function useAccounts() {
  return useQuery({ queryKey: ['accounts'], staleTime: STALE,
    queryFn: async () => ((await api.accounts.getAll()).data.accounts ?? []) as TodayAccount[] });
}
export function useLiquidity() {
  return useQuery({ queryKey: ['wealth', 'overview'], staleTime: STALE,
    queryFn: async () => (await api.wealth.overview()).data as { currency: string; liquidity: number; receivables: number } });
}
/** Liquidità a fine giornata negli ultimi 30 giorni (ricostruita dai movimenti, non dagli snapshot). */
export function useLiquidityHistory() {
  return useQuery({ queryKey: ['wealth', 'liquidity-history', 30], staleTime: 5 * 60_000,
    queryFn: async () => { const d = (await api.wealth.liquidityHistory(30)).data; return (Array.isArray(d) ? d : []) as HistoryPoint[]; } });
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
