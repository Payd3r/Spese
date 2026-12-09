import { lazy } from 'react';
import { registerRoute } from '@/app';

registerRoute({ path: '/insights', tab: 'insights', component: lazy(() => import('./index')) });
registerRoute({ path: '/insights/category/:id', tab: 'insights', component: lazy(() => import('./CategoryDetail')) });
