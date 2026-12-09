import { lazy } from 'react';
import { registerRoute } from '@/app';

registerRoute({ path: '/', tab: 'today', component: lazy(() => import('./index')) });
