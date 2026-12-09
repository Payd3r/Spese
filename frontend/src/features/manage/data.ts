import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, isFullyOnline } from '@/lib/api';
import { db, type CachedLoanRepayment } from '@/lib/db';
import type { Account, Category, Loan, LoanDetail, LoanRepayment, Transaction } from '@/types/api';

/* ---------- types ---------- */
export interface Tag { id: number; name: string; usage: number }
export interface Recurring {
  id: number; title: string; amount: number; frequency: 'monthly' | 'quarterly' | 'yearly';
  dayOfMonth: number; startMonth: number; accountId: number | null; categoryId: number | null; active: boolean;
}
export interface TransferItem {
  key: string; date: string; amount: number; currency?: string; note?: string;
  fromName?: string; toName?: string; fromId?: number; toId?: number; txIds: number[]; paired: boolean;
}

export const errMsg = (e: unknown, fallback = 'Operazione non riuscita') => {
  const x = e as { response?: { data?: { message?: string; error?: string } }; message?: string };
  return x?.response?.data?.message || x?.response?.data?.error || x?.message || fallback;
};

/** After any write: refresh every query (other features read the same server data). */
export const refreshAll = (qc: QueryClient) => qc.invalidateQueries();

const QK = { accounts: ['manage', 'accounts'], categories: ['manage', 'categories'], loans: ['manage', 'loans'], recurring: ['manage', 'recurring'], tags: ['manage', 'tags'] } as const;
const opts = { networkMode: 'always' as const, staleTime: 15_000, retry: 1 };

/* ---------- accounts ---------- */
async function loadAccounts(): Promise<Account[]> {
  if (isFullyOnline()) {
    try {
      const r = await api.accounts.getAll();
      const list: Account[] = r.data.accounts || [];
      await db.cachedAccounts.bulkPut(list as never);
      return list;
    } catch (e) {
      const cached = await db.cachedAccounts.toArray();
      if (!cached.length) throw e;
      return cached as unknown as Account[];
    }
  }
  return (await db.cachedAccounts.toArray()) as unknown as Account[];
}
export const useAccounts = () => useQuery({ queryKey: QK.accounts, queryFn: loadAccounts, ...opts });

/* ---------- categories ---------- */
async function loadCategories(): Promise<Category[]> {
  if (isFullyOnline()) {
    try {
      const r = await api.categories.getAll();
      const list: Category[] = r.data.categories || [];
      await db.cachedCategories.bulkPut(list as never);
      return list;
    } catch (e) {
      const cached = await db.cachedCategories.toArray();
      if (!cached.length) throw e;
      return cached as unknown as Category[];
    }
  }
  return (await db.cachedCategories.toArray()) as unknown as Category[];
}
export const useCategories = () => useQuery({ queryKey: QK.categories, queryFn: loadCategories, ...opts });

/* ---------- loans (offline aware) ---------- */
type PendingRepayment = CachedLoanRepayment & { isPending?: boolean };

async function pendingView(loans: Loan[]): Promise<Loan[]> {
  const ops = await db.pendingLoanOperations.toArray();
  const closed = new Set(ops.filter((o) => o.type === 'close').map((o) => o.loanId ?? o.data?.loanId));
  const deleted = new Set(ops.filter((o) => o.type === 'delete').map((o) => o.loanId ?? o.data?.loanId));
  const repaid = new Map<number, number>();
  ops.filter((o) => o.type === 'repayment').forEach((o) => {
    const id = o.loanId ?? o.data?.loanId;
    repaid.set(id, (repaid.get(id) || 0) + (o.data?.amount || 0));
  });
  return loans
    .filter((l) => !deleted.has(l.id))
    .map((l) => ({
      ...l,
      status: closed.has(l.id) ? 'closed' : l.status,
      totalRepaid: (l.totalRepaid || 0) + (repaid.get(l.id) || 0),
    }));
}

async function loadLoans(): Promise<Loan[]> {
  let list: Loan[];
  if (isFullyOnline()) {
    try {
      const r = await api.loans.getAll();
      const server: Loan[] = Array.isArray(r.data.loans) ? r.data.loans : [];
      await db.cachedLoans.bulkPut(server as never);
      const pendingCreated = ((await db.cachedLoans.toArray()) as unknown as Loan[]).filter((l) => l.id < 0);
      list = [...pendingCreated, ...server];
    } catch (e) {
      const cached = await db.cachedLoans.toArray();
      if (!cached.length) throw e;
      list = cached as unknown as Loan[];
    }
  } else {
    list = (await db.cachedLoans.toArray()) as unknown as Loan[];
  }
  return pendingView(list);
}
export const useLoans = () => useQuery({ queryKey: QK.loans, queryFn: loadLoans, ...opts });

async function loadLoanDetail(id: number): Promise<LoanDetail> {
  const fromCache = async () => {
    const cached = await db.cachedLoans.get(id);
    if (!cached) throw new Error('Prestito non disponibile offline');
    const reps = (await db.cachedLoanRepayments.where('loanId').equals(id).toArray()) as unknown as LoanRepayment[];
    const [view] = await pendingView([cached as unknown as Loan]);
    return { ...view, repayments: reps.sort((a, b) => b.repaymentDate.localeCompare(a.repaymentDate)), totalRepaid: view.totalRepaid || 0 } as LoanDetail;
  };
  if (id > 0 && isFullyOnline()) {
    try {
      const r = await api.loans.getOne(id);
      const d: LoanDetail = r.data;
      await db.cachedLoans.put(d as never);
      if (d.repayments?.length) await db.cachedLoanRepayments.bulkPut(d.repayments as never);
      const pendingReps = ((await db.cachedLoanRepayments.where('loanId').equals(id).toArray()) as PendingRepayment[]).filter((x) => x.isPending);
      const [view] = await pendingView([d]);
      return { ...view, repayments: [...(pendingReps as unknown as LoanRepayment[]), ...(d.repayments || [])], totalRepaid: view.totalRepaid || 0 } as LoanDetail;
    } catch {
      return fromCache();
    }
  }
  return fromCache();
}
export const useLoanDetail = (id: number) => useQuery({ queryKey: [...QK.loans, id], queryFn: () => loadLoanDetail(id), ...opts });

/* ---------- recurring / tags ---------- */
export const useRecurring = () => useQuery<Recurring[]>({
  queryKey: QK.recurring, ...opts,
  queryFn: async () => { const r = await api.analytics.recurring(); return Array.isArray(r.data) ? r.data : r.data?.recurring || []; },
});
export const useTags = () => useQuery<Tag[]>({
  queryKey: QK.tags, ...opts,
  queryFn: async () => { const r = await api.ai.tags(); return Array.isArray(r.data) ? r.data : r.data?.tags || []; },
});

/* ---------- transfers (= pairs of "Trasferimento" transactions) ---------- */
export async function fetchTransfers(offset: number, limit: number): Promise<{ items: TransferItem[]; more: boolean }> {
  const cats: Category[] = (await api.categories.getAll()).data.categories || [];
  const ids = cats.filter((c) => c.name === 'Trasferimento').map((c) => c.id);
  if (!ids.length) return { items: [], more: false };
  const pages = await Promise.all(ids.map((categoryId) => api.transactions.getAll({ categoryId, includeLoans: true, limit, offset })));
  const txs: Transaction[] = pages.flatMap((p) => p.data.transactions || []);
  const more = pages.some((p) => (p.data.transactions || []).length >= limit);
  const out: Transaction[] = txs.filter((t) => t.type === 'expense').sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
  const inc = txs.filter((t) => t.type === 'income');
  const used = new Set<number>();
  const items: TransferItem[] = out.map((o) => {
    const m = inc.find((i) => !used.has(i.id) && i.transactionDate === o.transactionDate && i.accountId !== o.accountId
      && Math.abs((i.originalAmount ?? i.amount) - (o.originalAmount ?? o.amount)) < 0.005)
      ?? inc.find((i) => !used.has(i.id) && i.transactionDate === o.transactionDate && i.accountId !== o.accountId);
    if (m) used.add(m.id);
    return {
      key: `t${o.id}`, date: o.transactionDate, amount: o.amount, currency: o.accountCurrency,
      note: o.title && !/^Trasferimento (a|da) /.test(o.title) ? o.title : undefined,
      fromName: o.accountName, toName: m?.accountName, fromId: o.accountId, toId: m?.accountId,
      txIds: m ? [o.id, m.id] : [o.id], paired: !!m,
    };
  });
  inc.filter((i) => !used.has(i.id)).forEach((i) => items.push({
    key: `t${i.id}`, date: i.transactionDate, amount: i.amount, currency: i.accountCurrency, toName: i.accountName, toId: i.accountId, txIds: [i.id], paired: false,
  }));
  items.sort((a, b) => b.date.localeCompare(a.date));
  return { items, more };
}

export const useInvalidate = () => { const qc = useQueryClient(); return () => refreshAll(qc); };
