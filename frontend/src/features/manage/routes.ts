import { lazy } from 'react';
import { registerRoute } from '@/app';

registerRoute({ path: '/more/accounts', tab: 'more', component: lazy(() => import('./Accounts')) });
registerRoute({ path: '/more/categories', tab: 'more', component: lazy(() => import('./Categories')) });
registerRoute({ path: '/more/loans', tab: 'more', component: lazy(() => import('./Loans')) });
registerRoute({ path: '/more/loans/:id', tab: 'more', component: lazy(() => import('./LoanDetail')) });
registerRoute({ path: '/more/recurring', tab: 'more', component: lazy(() => import('./Recurring')) });
registerRoute({ path: '/more/transfers', tab: 'more', component: lazy(() => import('./Transfers')) });
registerRoute({ path: '/more/tags', tab: 'more', component: lazy(() => import('./Tags')) });
