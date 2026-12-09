import { useQuery } from '@tanstack/react-query';
import { analyticsApi, categoriesApi, transactionsApi } from './api';
import type { Tx } from './model';

export const useTransactions = (startDate: string, endDate: string, extra: { categoryId?: number } = {}) =>
  useQuery({
    queryKey: ['insights', 'tx', startDate, endDate, extra.categoryId ?? null],
    queryFn: async (): Promise<Tx[]> => {
      const r = await transactionsApi({ startDate, endDate, limit: 5000, ...extra });
      return (r.data?.transactions ?? []) as Tx[];
    },
  });

export interface Forecast { currency: string; liquidity: number; remainingRecurring: number; projected: number; upcoming: Array<{ id: number; title: string; amount: number; day: number }> }
export interface Pace { day: number; current: number; average: number; ratio: number | null; status: 'green' | 'yellow' | 'red' | 'unknown'; monthsUsed: number }
export interface Fees { year: number; total: number; byMonth: number[]; items: Array<{ id: number; title: string; amount: number; date: string; account: string }> }
export interface Recurring { id: number; title: string; amount: number; frequency: 'monthly' | 'quarterly' | 'yearly'; dayOfMonth: number; active: boolean }

export const useForecast = (enabled: boolean) => useQuery({ queryKey: ['insights', 'forecast'], enabled, queryFn: async () => (await analyticsApi.monthForecast()).data as Forecast });
export const usePace = (enabled: boolean) => useQuery({ queryKey: ['insights', 'pace'], enabled, queryFn: async () => (await analyticsApi.spendingPace()).data as Pace });
export const useFees = (year: number) => useQuery({ queryKey: ['insights', 'fees', year], queryFn: async () => (await analyticsApi.fees(year)).data as Fees });
export const useRecurring = () => useQuery({ queryKey: ['insights', 'recurring'], queryFn: async () => (await analyticsApi.recurring()).data as Recurring[] });
export const useCategories = () => useQuery({ queryKey: ['insights', 'categories'], staleTime: 5 * 60_000, queryFn: async () => (await categoriesApi.getAll()).data as Array<{ id: number; name: string; icon?: string; color?: string; type: 'income' | 'expense' }> });
