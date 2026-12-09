import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { v4 as uuidv4 } from 'uuid';
import { api, isFullyOnline } from '@/lib/api';
import { db } from '@/lib/db';
import { getUserId } from '@/lib/authStorage';
import { addPendingDelete, addPendingTransaction, addPendingTransfer, addPendingUpdate } from '@/lib/sync';
import { isVisibleTransactionCategory, sortCategoriesByUsage } from '@/lib/cacheManager';
import { createStore } from '@/native/store';
import { toast, toastUndo } from '@/native';
import type { Account, Category } from '@/types/api';
import { type Move, TRANSFER_CATEGORY, dayToApi, errMsg, isNetErr, toMove } from './model';
import { type MoveFilters, dateRange, isSortedByDate, matches, needsScan, sortMoves } from './filters';

/* ------------------------------------------------------------------ change bus */
export function invalidateMoves() {
  window.dispatchEvent(new Event('moves:changed'));
  window.dispatchEvent(new Event('transactionUpdated')); // legacy listeners (today/wealth features)
}
export function useMovesChanged(cb: () => void) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    const h = () => ref.current();
    window.addEventListener('moves:changed', h);
    return () => window.removeEventListener('moves:changed', h);
  }, []);
}

/* ------------------------------------------------------------------ reference data (stale-while-revalidate over Dexie) */
async function refresh<T>(qc: QueryClient, key: string, fetcher: () => Promise<T>) {
  try { qc.setQueryData([key], await fetcher()); } catch { /* keep cache */ }
}
const fetchAccounts = async (): Promise<Account[]> => {
  const r = await api.accounts.getAll();
  const list: Account[] = Array.isArray(r.data.accounts) ? r.data.accounts : [];
  await db.cachedAccounts.bulkPut(list as never);
  return list;
};
const fetchCategories = async (): Promise<Category[]> => {
  const r = await api.categories.getAll();
  const list: Category[] = Array.isArray(r.data.categories) ? r.data.categories : [];
  await db.cachedCategories.bulkPut(list as never);
  return list;
};

export function useAccounts() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['accounts'], networkMode: 'always',
    queryFn: async () => {
      const cached = (await db.cachedAccounts.toArray()) as unknown as Account[];
      if (cached.length) { if (isFullyOnline()) void refresh(qc, 'accounts', fetchAccounts); return cached; }
      return fetchAccounts();
    },
  });
}
export function useCategories() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['categories'], networkMode: 'always',
    queryFn: async () => {
      const cached = (await db.cachedCategories.toArray()) as unknown as Category[];
      if (cached.length > 3) { if (isFullyOnline()) void refresh(qc, 'categories', fetchCategories); return cached; }
      return fetchCategories();
    },
  });
}
export interface Tag { id: number; name: string; usage?: number }
const TAGS_KEY = 'moves.tags.cache';
export function useTags() {
  return useQuery({
    queryKey: ['tags'], networkMode: 'always',
    queryFn: async (): Promise<Tag[]> => {
      try {
        const r = await api.ai.tags();
        const list: Tag[] = r.data.tags ?? r.data ?? [];
        localStorage.setItem(TAGS_KEY, JSON.stringify(list));
        return list;
      } catch (e) {
        try { return JSON.parse(localStorage.getItem(TAGS_KEY) || '[]'); } catch { return []; }
      }
    },
    staleTime: 60_000,
  });
}

/** Categories usable when creating/editing a movement of `type` (hides system Trasferimento/Prestito...). */
export function pickableCategories(all: Category[] | undefined, type: 'income' | 'expense', keepId?: number | null) {
  return sortCategoriesByUsage((all ?? []).filter((c) => c.type === type && (isVisibleTransactionCategory(c) || c.id === keepId)));
}
export function transferCategories(all: Category[] | undefined) {
  const t = (all ?? []).filter((c) => c.name === TRANSFER_CATEGORY && c.isSystem);
  return { expense: t.find((c) => c.type === 'expense'), income: t.find((c) => c.type === 'income') };
}

/* ------------------------------------------------------------------ hidden (optimistic delete) store */
export const hiddenStore = createStore<{ keys: string[] }>({ keys: [] });
const hide = (keys: string[]) => hiddenStore.set((s) => ({ keys: [...s.keys, ...keys] }));
const unhide = (keys: string[]) => hiddenStore.set((s) => ({ keys: s.keys.filter((k) => !keys.includes(k)) }));

/* ------------------------------------------------------------------ list loading */
export const PAGE = 50;
const SCAN_PAGE = 200;

interface Raw { items: Move[]; rawCount: number; total: number; offline: boolean }

async function overlay() {
  const [dels, upds, creates, transfers] = await Promise.all([
    db.pendingDeletes.where('entity').equals('transaction').toArray(),
    db.pendingUpdates.where('entity').equals('transaction').toArray(),
    db.pendingTransactions.toArray(),
    db.pendingTransfers.toArray(),
  ]);
  const [accs, cats] = await Promise.all([db.cachedAccounts.toArray(), db.cachedCategories.toArray()]);
  const accName = new Map(accs.map((a) => [a.id, a]));
  const catById = new Map(cats.map((c) => [c.id, c]));
  const pend: Move[] = creates.map((p) => ({
    id: -1, key: `p:${p.tempId}`, pending: 'create', userId: p.userId, accountId: p.accountId, categoryId: p.categoryId,
    amount: p.amount, type: p.type, title: p.title, note: p.note, transactionDate: p.transactionDate, createdAt: p.createdAt, updatedAt: p.createdAt,
    accountName: p.accountName ?? accName.get(p.accountId)?.name, accountCurrency: p.accountCurrency,
    categoryName: p.categoryName ?? catById.get(p.categoryId)?.name, categoryIcon: p.categoryIcon, categoryColor: p.categoryColor,
    categoryExcludeFromTotals: p.categoryExcludeFromTotals, originalCurrency: p.currency && p.currency !== p.accountCurrency ? p.currency : undefined,
    originalAmount: p.currency && p.currency !== p.accountCurrency ? p.amount : undefined, tags: [],
  }));
  for (const t of transfers) {
    const from = accName.get(t.fromAccountId), to = accName.get(t.toAccountId);
    pend.push({
      id: -1, key: `p:${t.id}`, pending: 'transfer', userId: t.userId, accountId: t.fromAccountId, categoryId: t.transferExpenseCategoryId ?? 0,
      amount: t.amount, type: 'expense', title: t.note || `Giroconto verso ${to?.name ?? 'conto'}`, transactionDate: t.transferDate, createdAt: t.createdAt,
      updatedAt: t.createdAt, accountName: from?.name, accountCurrency: from?.currency, categoryName: TRANSFER_CATEGORY, categoryIcon: 'lucide:ArrowLeftRight',
      transferTo: to?.name, tags: [],
    });
  }
  return {
    deleted: new Set(dels.map((d) => d.entityId)),
    updates: new Map<number, Record<string, any>[]>(upds.reduce((m, u) => { (m.get(u.entityId) ?? m.set(u.entityId, []).get(u.entityId)!).push(u.data); return m; }, new Map<number, Record<string, any>[]>())),
    pending: pend,
    cats: catById, accs: accName,
  };
}

function applyOverlay(items: Move[], ov: Awaited<ReturnType<typeof overlay>>): Move[] {
  return items.filter((m) => !ov.deleted.has(m.id)).map((m) => {
    const u = ov.updates.get(m.id);
    if (!u) return m;
    const merged: Move = { ...m };
    for (const d of u) {
      Object.assign(merged, d);
      if (d.categoryId != null) { const c = ov.cats.get(d.categoryId); if (c) Object.assign(merged, { categoryName: c.name, categoryIcon: c.icon, categoryColor: c.color }); }
      if (d.accountId != null) { const a = ov.accs.get(d.accountId); if (a) Object.assign(merged, { accountName: a.name, accountCurrency: a.currency }); }
    }
    return merged;
  });
}

async function cacheRows(rows: Move[]) {
  const uid = getUserId();
  if (!uid) return;
  try { await db.cachedTransactions.bulkPut(rows.map(({ key, pending, transferTo, ...r }) => ({ ...r, userId: uid })) as never); } catch { /* ignore */ }
}

async function fetchRaw(f: MoveFilters, search: string, tagNames: string[], offset: number, limit: number): Promise<Raw> {
  const ov = await overlay();
  const { startDate, endDate } = dateRange(f);
  const withPending = (items: Move[]) => (offset === 0 ? [...ov.pending, ...items] : items);
  if (isFullyOnline()) {
    try {
      const r = await api.transactions.getAll({
        limit, offset, search: search.trim() || undefined,
        type: f.kind === 'expense' || f.kind === 'income' ? f.kind : undefined,
        startDate: startDate || undefined, endDate: endDate ? `${endDate}T23:59:59.999` : undefined,
        accountId: f.accountIds.length === 1 ? f.accountIds[0] : undefined,
        categoryId: f.categoryIds.length === 1 ? f.categoryIds[0] : undefined,
        includeLoans: true,
        ...(tagNames.length === 1 && f.tagIds.length === 1 ? { tagId: f.tagIds[0] } : {}),
      } as never);
      const rows: Move[] = (r.data.transactions || []).map(toMove);
      void cacheRows(rows);
      return { items: withPending(applyOverlay(rows, ov)), rawCount: rows.length, total: r.data.total ?? rows.length, offline: false };
    } catch (e: any) { if (!isNetErr(e)) throw e; }
  }
  // offline: everything from Dexie, filtered here, paged by slice
  const all = ((await db.cachedTransactions.toArray()) as unknown as Move[]).map((m) => toMove(m));
  const list = sortMoves(applyOverlay(all, ov), f.sortBy).filter((m) => matches(m, f, search, tagNames));
  const slice = list.slice(offset, offset + limit);
  return { items: withPending(slice), rawCount: slice.length, total: list.length, offline: true };
}

export interface MovesListState {
  items: Move[]; loading: boolean; loadingMore: boolean; hasMore: boolean; error: string | null; offline: boolean;
}

export function useMovesList(f: MoveFilters, search: string, tagNames: string[]) {
  const [st, setSt] = useState<MovesListState>({ items: [], loading: true, loadingMore: false, hasMore: false, error: null, offline: false });
  const gen = useRef(0);
  const raw = useRef({ offset: 0, total: 0 });
  const cur = useRef({ f, search, tagNames });
  cur.current = { f, search, tagNames };
  const itemsRef = useRef<Move[]>([]);
  const busy = useRef(false);

  const run = useCallback(async (mode: 'reset' | 'refresh' | 'more') => {
    const g = mode === 'more' ? gen.current : ++gen.current;
    if (mode === 'more' && busy.current) return;
    busy.current = true;
    const { f: ff, search: ss, tagNames: tn } = cur.current;
    const scan = needsScan(ff) || !!ss;
    const size = scan ? SCAN_PAGE : PAGE;
    const all = !isSortedByDate(ff) || ff.sortBy === 'date_asc';
    const keep = mode === 'more' ? itemsRef.current : [];
    let off = mode === 'more' ? raw.current.offset : 0;
    const want = mode === 'refresh' ? Math.max(itemsRef.current.filter((m) => !m.pending).length, PAGE) : PAGE;
    let acc = [...keep];
    let total = raw.current.total, more = true, offline = false;
    if (mode === 'reset') setSt((s) => ({ ...s, loading: true, error: null }));
    if (mode === 'more') setSt((s) => ({ ...s, loadingMore: true }));
    try {
      let guard = 0;
      while (more && guard++ < 60) {
        const r = await fetchRaw(ff, ss, tn, off, size);
        if (g !== gen.current) return;
        off += r.rawCount; total = r.total; offline = r.offline;
        const seen = new Set(acc.map((m) => m.key));
        const matched = r.items.filter((m) => !seen.has(m.key) && (!r.offline || true) && matches(m, ff, ss, tn));
        acc = acc.concat(matched);
        more = r.rawCount > 0 && off < r.total;
        const target = all ? Infinity : mode === 'more' ? keep.length + PAGE : want;
        if (acc.length >= target || acc.length >= 5000) break;
      }
      if (g !== gen.current) return;
      if (all) acc = sortMoves(acc, ff.sortBy);
      raw.current = { offset: off, total };
      itemsRef.current = acc;
      setSt({ items: acc, loading: false, loadingMore: false, hasMore: more, error: null, offline });
    } catch (e: any) {
      if (g !== gen.current) return;
      setSt((s) => ({ ...s, loading: false, loadingMore: false, error: errMsg(e, 'Impossibile caricare i movimenti') }));
    } finally { if (g === gen.current) busy.current = false; else if (mode !== 'more') busy.current = false; }
  }, []);

  const key = JSON.stringify([f, search, tagNames]);
  useEffect(() => { busy.current = false; void run('reset'); }, [key, run]);
  useMovesChanged(() => { busy.current = false; void run('refresh'); });
  const loadMore = useCallback(() => { if (!busy.current) void run('more'); }, [run]);
  const reload = useCallback(() => { busy.current = false; return run('refresh'); }, [run]);
  return { ...st, loadMore, reload };
}

/** Detail fetch: list endpoint carries tags/review state, getOne doesn't. */
export async function fetchMove(id: number): Promise<Move | null> {
  const cached = (await db.cachedTransactions.get(id)) as unknown as Move | undefined;
  if (isFullyOnline()) {
    try {
      const one = toMove((await api.transactions.getOne(id)).data);
      let merged: Move = { ...(cached ? toMove(cached) : {}), ...one } as Move;
      try {
        const r = await api.transactions.getAll({ search: one.title, limit: 200, includeLoans: true } as never);
        const full = (r.data.transactions || []).find((t: any) => t.id === id);
        if (full) merged = { ...merged, ...toMove(full) };
      } catch { /* optional */ }
      void cacheRows([merged]);
      return merged;
    } catch (e: any) { if (e?.response?.status === 404) return null; if (!cached) throw e; }
  }
  if (!cached) return null;
  const ov = await overlay();
  return applyOverlay([toMove(cached)], ov)[0] ?? null;
}

/* ------------------------------------------------------------------ mutations */
export interface SaveInput {
  id?: number;
  type: 'income' | 'expense';
  amount: number;
  currency: string;
  title: string;
  note?: string;
  categoryId: number;
  accountId: number;
  /** yyyy-mm-dd; ignored when `keepDate` is provided (unchanged on edit) */
  day: string;
  keepDate?: string;
  tagIds: number[];
  prevTagIds?: number[];
}
export interface SaveResult { offline: boolean }

export async function saveMove(i: SaveInput): Promise<SaveResult> {
  const uid = getUserId();
  const base = {
    accountId: i.accountId, categoryId: i.categoryId, amount: i.amount, currency: i.currency, type: i.type,
    title: i.title, note: i.note || undefined, transactionDate: i.keepDate ?? dayToApi(i.day),
  };
  if (i.id == null) {
    const clientRequestId = uuidv4();
    const queue = async () => {
      if (!uid) throw new Error('Utente non autenticato');
      const tempId = await addPendingTransaction(uid, { ...base, clientRequestId, tagIds: i.tagIds } as never);
      await db.pendingTransactions.update(tempId, { clientRequestId, tagIds: i.tagIds });
      return { offline: true };
    };
    if (!isFullyOnline()) { const r = await queue(); invalidateMoves(); return r; }
    try {
      const res = await api.transactions.create({ ...base, clientRequestId });
      if (i.tagIds.length && res.data?.id) { try { await api.ai.bulkTags([res.data.id], i.tagIds, []); } catch { /* best effort */ } }
      invalidateMoves();
      return { offline: false };
    } catch (e: any) {
      if (!isNetErr(e)) throw e;
      const r = await queue(); invalidateMoves(); return r;
    }
  }
  // edit
  const payload = { ...base };
  const queue = async () => {
    await addPendingUpdate('transaction', i.id!, payload);
    const ex = await db.cachedTransactions.get(i.id!);
    if (ex) await db.cachedTransactions.put({ ...ex, ...payload } as never);
    return { offline: true };
  };
  if (!isFullyOnline()) { const r = await queue(); invalidateMoves(); return r; }
  try {
    await api.transactions.update(i.id, payload);
    const prev = i.prevTagIds ?? [];
    const add = i.tagIds.filter((t) => !prev.includes(t)), rem = prev.filter((t) => !i.tagIds.includes(t));
    if (add.length || rem.length) { try { await api.ai.bulkTags([i.id], add, rem); } catch { /* best effort */ } }
    invalidateMoves();
    return { offline: false };
  } catch (e: any) {
    if (!isNetErr(e)) throw e;
    const r = await queue(); invalidateMoves(); return r;
  }
}

export interface TransferInput {
  fromAccount: Account; toAccount: Account; amount: number; toAmount?: number; note?: string; day: string;
  cats: { expense: Category; income: Category };
}
export async function saveTransfer(i: TransferInput): Promise<SaveResult> {
  const uid = getUserId();
  const fromReq = uuidv4(), toReq = uuidv4();
  const date = dayToApi(i.day);
  const cross = i.fromAccount.currency !== i.toAccount.currency && i.toAmount != null && i.toAmount > 0;
  const queue = async () => {
    if (!uid) throw new Error('Utente non autenticato');
    await addPendingTransfer(uid, {
      fromAccountId: i.fromAccount.id, toAccountId: i.toAccount.id, amount: i.amount, currency: i.fromAccount.currency,
      note: i.note || undefined, transferDate: date, transferExpenseCategoryId: i.cats.expense.id, transferIncomeCategoryId: i.cats.income.id,
      ...(cross ? { toAmount: i.toAmount, toCurrency: i.toAccount.currency } : {}), fromRequestId: fromReq, toRequestId: toReq,
    });
    return { offline: true };
  };
  if (!isFullyOnline()) { const r = await queue(); invalidateMoves(); return r; }
  try {
    await api.transactions.create({
      accountId: i.fromAccount.id, categoryId: i.cats.expense.id, amount: i.amount, currency: i.fromAccount.currency, type: 'expense',
      title: i.note || `Trasferimento a ${i.toAccount.name}`, transactionDate: date, clientRequestId: fromReq,
    });
    await api.transactions.create({
      accountId: i.toAccount.id, categoryId: i.cats.income.id, amount: cross ? i.toAmount! : i.amount,
      currency: cross ? i.toAccount.currency : i.fromAccount.currency, type: 'income',
      title: i.note || `Trasferimento da ${i.fromAccount.name}`, transactionDate: date, clientRequestId: toReq,
    });
    invalidateMoves();
    return { offline: false };
  } catch (e: any) {
    if (!isNetErr(e)) throw e;
    const r = await queue(); invalidateMoves(); return r; // same request ids: the server dedups a half-done transfer
  }
}

async function commitDelete(moves: Move[]) {
  for (const m of moves) {
    try {
      if (m.pending === 'create') await db.pendingTransactions.delete(m.key.slice(2));
      else if (m.pending === 'transfer') await db.pendingTransfers.delete(m.key.slice(2));
      else if (isFullyOnline()) { try { await api.transactions.delete(m.id); } catch (e: any) { if (e?.response?.status !== 404) { if (!isNetErr(e)) throw e; await addPendingDelete('transaction', m.id); } } }
      else await addPendingDelete('transaction', m.id);
      if (!m.pending) await db.cachedTransactions.delete(m.id);
    } catch (e: any) { toast.error(errMsg(e, `Impossibile eliminare "${m.title}"`)); }
  }
  unhide(moves.map((m) => m.key));
  invalidateMoves();
}

const flushers = new Set<() => void>();
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') [...flushers].forEach((f) => f()); });

/** Hides rows immediately, shows "Annulla" toast, deletes for real when the toast expires (or the app is backgrounded). */
export function deleteWithUndo(moves: Move[], onDone?: () => void) {
  if (!moves.length) return;
  const keys = moves.map((m) => m.key);
  hide(keys);
  let done = false;
  const commit = () => { if (done) return; done = true; window.clearTimeout(timer); flushers.delete(commit); void commitDelete(moves); onDone?.(); };
  const timer = window.setTimeout(commit, 5200);
  flushers.add(commit);
  toastUndo(moves.length === 1 ? 'Movimento eliminato' : `${moves.length} movimenti eliminati`, () => {
    if (done) return;
    done = true; window.clearTimeout(timer); flushers.delete(commit); unhide(keys);
  });
}

/** Change category on many movements (same type). */
export async function setCategory(moves: Move[], categoryId: number): Promise<{ offline: boolean }> {
  let offline = !isFullyOnline();
  for (const m of moves) {
    if (m.pending) { if (m.pending === 'create') await db.pendingTransactions.update(m.key.slice(2), { categoryId }); continue; }
    const q = async () => { await addPendingUpdate('transaction', m.id, { categoryId }); const ex = await db.cachedTransactions.get(m.id); if (ex) await db.cachedTransactions.put({ ...ex, categoryId } as never); offline = true; };
    if (offline) await q();
    else { try { await api.transactions.update(m.id, { categoryId }); } catch (e: any) { if (!isNetErr(e)) throw e; await q(); } }
  }
  invalidateMoves();
  return { offline };
}

export async function applyTags(ids: number[], add: number[], remove: number[]) {
  await api.ai.bulkTags(ids, add, remove);
  invalidateMoves();
}

export async function confirmReview(ids: number[]) {
  await api.ai.confirm(ids);
  invalidateMoves();
  window.dispatchEvent(new Event('moves:review'));
}

/** Tag names -> ids using the last known tag list (works offline). */
export function tagIdsFromNames(names: string[]): number[] {
  try {
    const list: Tag[] = JSON.parse(localStorage.getItem(TAGS_KEY) || '[]');
    return list.filter((t) => names.includes(t.name)).map((t) => t.id);
  } catch { return []; }
}

/** Number of AI movements to review (drives the Movimenti tab badge). */
export function useReviewCount() {
  const q = useQuery({
    queryKey: ['reviewCount'], networkMode: 'always',
    queryFn: async () => { try { return Number((await api.ai.reviewCount()).data.count) || 0; } catch { return 0; } },
    staleTime: 20_000,
  });
  const qc = useQueryClient();
  useMovesChanged(() => { void qc.invalidateQueries({ queryKey: ['reviewCount'] }); });
  useEffect(() => {
    const h = () => { void qc.invalidateQueries({ queryKey: ['reviewCount'] }); };
    window.addEventListener('moves:review', h);
    return () => window.removeEventListener('moves:review', h);
  }, [qc]);
  return q.data ?? 0;
}
