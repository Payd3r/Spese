import type { IconName } from '@/ui';

/** Row descriptor for the "Gestione" section of the Altro root (features/settings renders it). */
export interface ManageRow { id: string; title: string; icon: IconName; color: string; route: string; subtitle?: string }

export const manageRows: ManageRow[] = [
  { id: 'accounts', title: 'Conti', icon: 'Wallet', color: 'blue', route: '/more/accounts', subtitle: 'Saldi, riconciliazione' },
  { id: 'categories', title: 'Categorie', icon: 'Tag', color: 'orange', route: '/more/categories', subtitle: 'Spese ed entrate' },
  { id: 'loans', title: 'Prestiti', icon: 'HandCoins', color: 'green', route: '/more/loans', subtitle: 'Da riavere e rimborsi' },
  { id: 'recurring', title: 'Ricorrenti', icon: 'Repeat', color: 'purple', route: '/more/recurring', subtitle: 'Abbonamenti e rate' },
  { id: 'transfers', title: 'Giroconti', icon: 'ArrowLeftRight', color: 'teal', route: '/more/transfers', subtitle: 'Storico trasferimenti' },
  { id: 'tags', title: 'Tag', icon: 'Hash', color: 'indigo', route: '/more/tags' },
];

/** Entry points usable from other features (lazy: sheets are only loaded when opened). */
export const openAccountForm = async () => { const m = await import('./AccountFormSheet'); const { presentSheet } = await import('@/app'); const { createElement } = await import('react'); presentSheet(createElement(m.AccountFormSheet)); };
export const openLoanForm = async () => { const m = await import('./LoanFormSheet'); const { presentSheet } = await import('@/app'); const { createElement } = await import('react'); presentSheet(createElement(m.LoanFormSheet)); };
