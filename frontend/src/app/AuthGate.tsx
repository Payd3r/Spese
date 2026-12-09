import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { dismissAllSheets } from '@/native/sheet/store';

const Login = lazy(() => import('@/features/auth'));

/** Auth gate: splash while loading, Login when signed out, children when signed in. No flash, no reload on 401. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { isLoaded, isAuthenticated } = useAuth();
  useEffect(() => { if (!isAuthenticated) dismissAllSheets(); }, [isAuthenticated]);
  if (!isLoaded && !isAuthenticated) return <div className="vv-box app-root nv-splash" aria-busy="true" />;
  if (!isAuthenticated) {
    return (
      <div className="vv-box app-root" style={{ display: 'flex', flexDirection: 'column' }}>
        <Suspense fallback={null}><Login /></Suspense>
      </div>
    );
  }
  return <>{children}</>;
}
export const ProtectedRoute = AuthGate;
