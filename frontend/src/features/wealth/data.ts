import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface Holding {
  id: number; isin: string; ticker: string; name: string; quantity: number; avgCost: number; costBasis: number;
  quantityConfirmed: boolean; lastPrice: number | null; lastPriceAt: string | null; value: number; pnl: number; pnlPct: number;
}
export interface Overview {
  currency: string;
  liquidity: number; receivables: number; netWorth: number; netInvested: number; marketValue: number; investmentPnl: number;
  fineco: { netInvested: number; value: number; pnl: number; etfValue: number; etfCost: number; cashResidual: number; unallocated: number };
  kraken: { netDeposits: number; value: number; pnl: number; source: string };
  holdings: Holding[]; krakenConfigured: boolean;
}
export interface HistoryPoint { date: string; liquidity: number; netInvested: number; marketValue: number; netWorth: number }
export interface WealthAccount { id: number; name: string; icon?: string | null; currency: string; kind: 'liquidity' | 'investment'; balance: number }
export interface WealthSettings { kraken_initial_capital_adjust: number | string | null; fineco_base_capital: number | string | null; fineco_cash_residual: number | string | null; fineco_base_date: string | null; ai_lookback_days: number | string | null }
export interface LoanLite { id: number; title: string; amount: number; currency: string; status: string; totalRepaid: number }

const opts = { staleTime: 60_000, retry: 1 } as const;

export const useOverview = () => useQuery({ queryKey: ['wealth', 'overview'], queryFn: async () => (await api.wealth.overview()).data as Overview, ...opts });
export const useHistory = () => useQuery({ queryKey: ['wealth', 'history'], queryFn: async () => (await api.wealth.history(3650)).data as HistoryPoint[], ...opts });
export const useWealthSettings = () => useQuery({ queryKey: ['wealth', 'settings'], queryFn: async () => (await api.wealth.getSettings()).data as WealthSettings, ...opts });
export const useWealthAccounts = () => useQuery({ queryKey: ['wealth', 'accounts'], queryFn: async () => ((await api.accounts.getAll()).data.accounts ?? []) as WealthAccount[], ...opts });
export const useOpenLoans = () => useQuery({
  queryKey: ['wealth', 'loans'],
  queryFn: async () => ((await api.loans.getAll({ status: 'active' })).data.loans ?? []) as LoanLite[],
  ...opts,
});

/** Invalidate every wealth query (and account lists) after a mutation. */
export function useInvalidateWealth() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['wealth'] }), qc.invalidateQueries({ queryKey: ['accounts'] })]);
}

export const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
