import { useEffect, useState } from 'react';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useAuth } from '@/contexts/AuthContext';
import { SyncProvider } from '@/contexts/SyncContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { preloadCache, hasCacheData } from '@/lib/cacheManager';
import { queryClient, persister, PERSIST_MAX_AGE, PERSIST_BUSTER, shouldPersist } from '@/lib/queryClient';
import { prefetchMainTabs, prefetchData } from '@/lib/prefetch';
import { hideSplash } from '@/native/splash';
import { SheetHost } from '@/native/sheet/SheetHost';
import { OverlayHost } from '@/native/overlays';
import { ToastHost } from '@/native/ToastHost';
import { AuthGate } from './AuthGate';
import { ErrorBoundary, CrashScreen } from './ErrorBoundary';
import { dismissAllSheets } from '@/native/sheet/store';
import { toast } from '@/native/toast';
import { NavHost } from './nav/NavHost';
import { initNav, push } from './nav/store';
import { TabBar } from './TabBar';
import { OfflineBanner } from './OfflineBanner';
import { maybeSuggestInstall } from './sheets/InstallSheet';
import './routes';

let splashHidden = false;
function revealApp() { if (!splashHidden) { splashHidden = true; hideSplash(); } }
// hard cap: never keep the splash longer than 2.5s from page load
window.setTimeout(revealApp, Math.max(0, 2500 - performance.now()));

/** Hide the splash once the shell is mounted and either cached data is shown or the first fetches settled. */
function useRevealWhenReady(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const cache = queryClient.getQueryCache();
    const check = () => {
      const hasData = cache.getAll().some((q) => q.state.data !== undefined);
      if (hasData || queryClient.isFetching() === 0) { revealApp(); return true; }
      return false;
    };
    // wait one frame so the restored/cached screen has painted
    let unsub = () => {};
    const raf = requestAnimationFrame(() => {
      if (!check()) unsub = cache.subscribe(() => { if (check()) unsub(); });
    });
    return () => { cancelAnimationFrame(raf); unsub(); };
  }, [enabled]);
}

function openTxFromUrl(url: string) {
  try {
    const u = new URL(url, location.origin);
    const tx = u.searchParams.get('tx');
    if (tx && Number(tx) > 0) push(`/moves/${Number(tx)}`);
    else if (u.pathname !== '/' && u.pathname !== location.pathname) push(u.pathname + u.search);
  } catch { /* ignore */ }
}

function Shell() {
  const { isAuthenticated } = useAuth();
  const online = useOnlineStatus();
  useState(() => { initNav(); return true; });
  useRevealWhenReady(true);
  useEffect(() => { prefetchMainTabs(); prefetchData(); }, []);

  // deep links: push notification ?tx=<id> and SW postMessage
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get('tx')) { openTxFromUrl(location.href); }
    if (location.pathname === '/auth') history.replaceState(history.state, '', '/');
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'OPEN_TRANSACTION') openTxFromUrl(e.data.url); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    maybeSuggestInstall();
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, []);

  // offline cache bootstrap + periodic refresh (data layer behavior preserved)
  useEffect(() => {
    if (!isAuthenticated) return;
    (async () => {
      try {
        if (!(await hasCacheData())) await preloadCache();
        else preloadCache().catch(() => undefined);
      } catch (e) { console.error('Cache init failed', e); }
    })();
    const id = window.setInterval(() => { if (online) preloadCache().catch(() => undefined); }, 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [isAuthenticated, online]);

  // clear the app badge when the app is in the foreground
  useEffect(() => {
    const clear = () => { if (document.visibilityState === 'visible') (navigator as any).clearAppBadge?.().catch?.(() => undefined); };
    document.addEventListener('visibilitychange', clear); clear();
    return () => document.removeEventListener('visibilitychange', clear);
  }, []);

  return (
    <div id="nv-app-root" className="vv-box app-root">
      <NavHost />
      <TabBar />
      <OfflineBanner />
    </div>
  );
}

function Root() {
  const { isAuthenticated, isLoaded } = useAuth();
  useEffect(() => { if (isLoaded && !isAuthenticated) revealApp(); }, [isLoaded, isAuthenticated]);
  // sheets/overlays can render sync-aware content (SyncSheet): they must live inside SyncProvider when signed in
  const hosts = (
    <ErrorBoundary onError={() => { dismissAllSheets(); toast.error('Errore nella schermata'); }}>
      <SheetHost />
      <OverlayHost />
    </ErrorBoundary>
  );
  return isAuthenticated ? (
    <SyncProvider>
      <AuthGate><Shell /></AuthGate>
      {hosts}
    </SyncProvider>
  ) : (
    <>
      <AuthGate><Shell /></AuthGate>
      {hosts}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary fallback={(reset) => <CrashScreen reset={reset} />}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister,
          maxAge: PERSIST_MAX_AGE,
          buster: PERSIST_BUSTER,
          dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
        }}
      >
        <Root />
        <ToastHost />
      </PersistQueryClientProvider>
    </ErrorBoundary>
  );
}
