import { lazy, createElement } from 'react';
import './moves.css';
import { registerRoute, registerNewTransaction, type NewKind } from '@/app';
import { TransactionSheet, openTransaction, type TxSheetProps } from './TransactionSheet';
import { LoanRedirectSheet } from './LoanRedirectSheet';

registerRoute({ path: '/moves', tab: 'moves', component: lazy(() => import('./index')) });
registerRoute({ path: '/moves/review', tab: 'moves', component: lazy(() => import('./Review')) });
registerRoute({ path: '/moves/:id', tab: 'moves', component: lazy(() => import('./Detail')) });

// "+" of the tab bar and openNewTransaction(kind, ctx) from anywhere
registerNewTransaction((kind: NewKind, ctx?: Record<string, unknown>) =>
  kind === 'loan' ? createElement(LoanRedirectSheet) : createElement(TransactionSheet, { kind, ...(ctx as Partial<TxSheetProps>) }));

/** Open the new/edit movement sheet with optional prefill (accountId, categoryId, date, title, amount, note, tagIds, editing, duplicate via fields). */
export { openTransaction, type TxSheetProps };
export { openCategoryPicker, openAccountPicker, openTagPicker, openBulkTags } from './pickers';
export { duplicateMove, editMove } from './actions';
export { openFilters } from './FiltersSheet';
export { setFilters as setMoveFilters, resetFilters as resetMoveFilters } from './filters';
export { invalidateMoves } from './data';
