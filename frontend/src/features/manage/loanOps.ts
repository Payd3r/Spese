import { api, isFullyOnline } from '@/lib/api';
import { db } from '@/lib/db';
import { addPendingLoanOperation } from '@/lib/sync';
import { getCachedUser } from '@/lib/authStorage';
import type { Loan } from '@/types/api';

const uid = () => getCachedUser()?.id || 'local';
const now = () => new Date().toISOString();

export interface NewLoan { title: string; amount: number; currency: string; fromAccountId: number; categoryId: number; loanDate: string; note?: string }
export interface NewRepayment { amount: number; currency: string; toAccountId: number; repaymentDate: string; description?: string }

/** Create loan: online -> API, offline -> queue + optimistic cache row (negative temp id). */
export async function createLoan(p: NewLoan): Promise<{ queued: boolean }> {
  if (isFullyOnline()) { await api.loans.create(p); return { queued: false }; }
  const tempId = -Date.now();
  await addPendingLoanOperation(uid(), { type: 'create', data: { ...p, tempId }, timestamp: now() });
  const [acc, cat] = await Promise.all([db.cachedAccounts.get(p.fromAccountId), db.cachedCategories.get(p.categoryId)]);
  await db.cachedLoans.put({
    id: tempId, userId: uid(), ...p, status: 'active', createdAt: now(), updatedAt: now(), totalRepaid: 0,
    fromAccountName: acc?.name, fromAccountCurrency: acc?.currency, categoryName: cat?.name, categoryIcon: cat?.icon, categoryColor: cat?.color,
    isPending: true, pendingAction: 'create',
  } as never);
  return { queued: true };
}

export async function addRepayment(loan: Loan, p: NewRepayment): Promise<{ queued: boolean }> {
  const offline = !isFullyOnline() || loan.id < 0 || loan.isPending === true;
  if (!offline) { await api.loans.addRepayment(loan.id, p); return { queued: false }; }
  const tempId = -Date.now();
  await addPendingLoanOperation(uid(), { type: 'repayment', loanId: loan.id, data: { ...p, tempId, loanId: loan.id }, timestamp: now() });
  const acc = await db.cachedAccounts.get(p.toAccountId);
  await db.cachedLoanRepayments.put({ id: tempId, loanId: loan.id, ...p, createdAt: now(), toAccountName: acc?.name, toAccountCurrency: acc?.currency, isPending: true } as never);
  return { queued: true };
}

export async function closeLoan(loan: Loan): Promise<{ queued: boolean; message?: string }> {
  if (isFullyOnline() && loan.id > 0 && !loan.isPending) {
    const r = await api.loans.close(loan.id);
    const remaining = r.data?.remainingAmount || 0;
    const over = r.data?.overpaidAmount || 0;
    const message = remaining > 0 ? `Spesa reale registrata: ${remaining.toFixed(2)} ${loan.currency} non rientrati`
      : over > 0 ? `Rientro oltre il prestito registrato come entrata: ${over.toFixed(2)} ${loan.currency}` : undefined;
    return { queued: false, message };
  }
  await addPendingLoanOperation(uid(), { type: 'close', loanId: loan.id, data: { loanId: loan.id }, timestamp: now() });
  await db.cachedLoans.update(loan.id, { status: 'closed', pendingAction: 'close' } as never);
  return { queued: true };
}

export async function deleteLoan(loan: Loan): Promise<{ queued: boolean }> {
  if (loan.id < 0) {
    // never reached the server: drop the queued create (and everything chained on it)
    const ops = await db.pendingLoanOperations.toArray();
    const ids = ops.filter((o) => o.loanId === loan.id || o.data?.loanId === loan.id || o.data?.tempId === loan.id).map((o) => o.id);
    await db.pendingLoanOperations.bulkDelete(ids);
    await db.cachedLoans.delete(loan.id);
    await db.cachedLoanRepayments.where('loanId').equals(loan.id).delete();
    return { queued: false };
  }
  if (isFullyOnline()) { await api.loans.delete(loan.id); await db.cachedLoans.delete(loan.id); return { queued: false }; }
  await addPendingLoanOperation(uid(), { type: 'delete', loanId: loan.id, data: { loanId: loan.id }, timestamp: now() });
  return { queued: true };
}
