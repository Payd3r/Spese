import { useQuery } from '@tanstack/react-query';
import { analyticsApi, categoriesApi, transactionsApi } from './api';
import type { Summary, Tx } from './model';

export const useTransactions = (startDate: string, endDate: string, extra: { categoryId?: number } = {}) =>
  useQuery({
    queryKey: ['insights', 'tx', startDate, endDate, extra.categoryId ?? null],
    queryFn: async (): Promise<Tx[]> => {
      // endDate è un giorno: includi tutta la giornata (prima '<= 2026-11-30' escludeva i movimenti con orario dell'ultimo giorno)
      const r = await transactionsApi({ startDate, endDate: /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? `${endDate}T23:59:59.999` : endDate, limit: 5000, ...extra });
      return (r.data?.transactions ?? []) as Tx[];
    },
  });

/** Fonte unica delle metriche di periodo: valuta base, esclusioni standard, ultimo giorno incluso. */
export const useSummary = (start: string, end: string, monthlyFrom?: string, categoryId?: number) =>
  useQuery({ queryKey: ['insights', 'summary', start, end, monthlyFrom ?? null, categoryId ?? null],
    queryFn: async () => (await analyticsApi.summary(start, end, monthlyFrom, categoryId)).data as Summary });

export interface Forecast { currency: string; liquidity: number; remainingRecurring: number; projected: number; upcoming: Array<{ id: number; title: string; amount: number; day: number }> }
export interface Pace { currency: string; day: number; current: number; average: number; ratio: number | null; status: 'green' | 'yellow' | 'red' | 'unknown'; monthsUsed: number }
export interface Fees { year: number; total: number; byMonth: number[]; items: Array<{ id: number; title: string; amount: number; date: string; account: string }> }
export interface Recurring { id: number; title: string; amount: number; frequency: 'monthly' | 'quarterly' | 'yearly'; dayOfMonth: number; active: boolean }

export const useForecast = (enabled: boolean) => useQuery({ queryKey: ['insights', 'forecast'], enabled, queryFn: async () => (await analyticsApi.monthForecast()).data as Forecast });
export const usePace = (enabled: boolean) => useQuery({ queryKey: ['insights', 'pace'], enabled, queryFn: async () => (await analyticsApi.spendingPace()).data as Pace });
export const useFees = (year: number) => useQuery({ queryKey: ['insights', 'fees', year], queryFn: async () => (await analyticsApi.fees(year)).data as Fees });
export const useRecurring = () => useQuery({ queryKey: ['insights', 'recurring'], queryFn: async () => (await analyticsApi.recurring()).data as Recurring[] });
export const useCategories = () => useQuery({ queryKey: ['insights', 'categories'], staleTime: 5 * 60_000, queryFn: async () => (await categoriesApi.getAll()).data as Array<{ id: number; name: string; icon?: string; color?: string; type: 'income' | 'expense' }> });
