import type { Transaction } from '@/types/api';

/** A movement as shown in lists: server transaction or a locally queued (offline) one. */
export type Move = Transaction & {
  /** stable React key: "123" or "p:<tempId>" */
  key: string;
  tags: string[];
  /** set for items that exist only in the offline queue */
  pending?: 'create' | 'transfer';
  /** destination account name (queued transfers) */
  transferTo?: string;
};

export const TRANSFER_CATEGORY = 'Trasferimento';
export const LOAN_CATEGORIES = ['Prestito', 'Restituzione prestito'];

export const isTransfer = (m: Pick<Transaction, 'categoryName'>) => m.categoryName === TRANSFER_CATEGORY;
export const isLoan = (m: Pick<Transaction, 'categoryName'>) => !!m.categoryName && LOAN_CATEGORIES.includes(m.categoryName);
export const needsReview = (m: Pick<Move, 'reviewStatus'>) => m.reviewStatus === 'pending_review';
export const isBanked = (m: Pick<Move, 'rawDescription'>) => !!m.rawDescription;

export const signed = (m: Pick<Transaction, 'amount' | 'type'>) => (m.type === 'expense' ? -Math.abs(m.amount) : Math.abs(m.amount));

export function toMove(t: any): Move {
  return { ...t, key: String(t.id), tags: Array.isArray(t.tags) ? t.tags : [], amount: Number(t.amount) };
}

/** Local yyyy-mm-dd of a server timestamp. */
export function localDay(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const todayISO = () => localDay(new Date().toString());

/** API wants a timestamp; date-only input becomes midnight UTC (same as the legacy app). */
export const dayToApi = (day: string) => new Date(day).toISOString();

export const errMsg = (e: any, fallback: string): string => e?.response?.data?.message || e?.response?.data?.error?.message || fallback;
export const isNetErr = (e: any) => !e?.response || e.response.status >= 500;
