import type { ReactElement } from 'react';
import { createStore } from '@/native/store';
import { presentSheet } from '@/native/sheet/store';
import { toast } from '@/native/toast';
import type { TabId } from './nav/registry';

export type NewKind = 'expense' | 'income' | 'transfer' | 'loan';
type Factory = (kind: NewKind, ctx?: Record<string, unknown>) => ReactElement;
let factory: Factory | null = null;

/** The moves feature registers its TransactionSheet factory here (called at module load in features/moves/routes.ts). */
export function registerNewTransaction(f: Factory) { factory = f; }

/** Opens the "new movement" sheet (same as the tab bar "+"). ctx e.g. {accountId, categoryId, date}. */
export function openNewTransaction(kind: NewKind = 'expense', ctx?: Record<string, unknown>) {
  if (!factory) { toast('Nuovo movimento non ancora disponibile'); return null; }
  return presentSheet(factory(kind, ctx));
}

/** Tab-bar badges: setTabBadge('moves', 3) / setTabBadge('more', null). */
export const badgeStore = createStore<Partial<Record<TabId, number | null>>>({});
export function setTabBadge(tab: TabId, n: number | null) {
  if ((badgeStore.get()[tab] ?? null) !== n) badgeStore.set({ [tab]: n });
}
