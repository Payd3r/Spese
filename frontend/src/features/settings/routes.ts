import { lazy } from 'react';
import { registerRoute, type RouteDef } from '@/app';
import './appearance'; // applies text size / reduce motion at startup

const R = (path: string, component: RouteDef['component']) => registerRoute({ path, tab: 'more', component });

R('/more', lazy(() => import('./index')));
R('/more/profile', lazy(() => import('./Profile')));
R('/more/banks', lazy(() => import('./Banks')));
R('/banking/callback', lazy(() => import('./BankingCallback')));
R('/more/sync', lazy(() => import('./SyncPage')));
R('/more/ai', lazy(() => import('./Ai')));
R('/more/notifications', lazy(() => import('./Notifications')));
R('/more/security', lazy(() => import('./Security')));
R('/more/appearance', lazy(() => import('./Appearance')));
R('/more/about', lazy(() => import('./About')));
R('/more/privacy', lazy(() => import('./Privacy')));
