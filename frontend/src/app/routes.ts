import { lazy } from 'react';
import { registerRoute } from './nav/registry';

// Every feature declares its screens in features/<x>/routes.ts (side-effect registerRoute calls).
import.meta.glob('../features/*/routes.ts', { eager: true });

// Native playground (sheets, alerts, menus, toasts...) only in dev or with ?dev=1
if (import.meta.env.DEV || location.search.includes('dev=1')) {
  registerRoute({ path: '/dev/ui', tab: 'more', component: lazy(() => import('@/ui/Catalog')) });
  registerRoute({ path: '/dev/native', tab: 'more', component: lazy(() => import('./DevPlayground')) });
}
