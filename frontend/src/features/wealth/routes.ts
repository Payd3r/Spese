import { lazy } from 'react';
import { registerRoute } from '@/app';

registerRoute({ path: '/wealth', tab: 'wealth', component: lazy(() => import('./index')) });
registerRoute({ path: '/wealth/account/:id', tab: 'wealth', component: lazy(() => import('./AccountDetail')) });
