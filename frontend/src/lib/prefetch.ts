import { queryClient } from './queryClient';
import { api } from './api';

const idle = (fn: () => void, timeout = 3000) => {
  const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => void);
  if (ric) ric(fn, { timeout }); else setTimeout(fn, 600);
};

/** Preload the lazy chunks of the main tabs and warm the heaviest shared data, after first paint. */
export function prefetchMainTabs() {
  idle(() => {
    // same module specifiers as features/*/routes.ts -> Vite reuses the chunks
    void import('@/features/moves/index').catch(() => undefined);
    idle(() => {
      void import('@/features/wealth/index').catch(() => undefined);
      void import('@/features/insights/index').catch(() => undefined);
      void import('@/features/settings/index').catch(() => undefined);
    });
  });
}

/** Parallel, deduplicated warm-up of data used by several tabs (skips fresh/persisted-fresh queries). */
export function prefetchData() {
  idle(() => {
    void queryClient.prefetchQuery({
      queryKey: ['wealth', 'overview'],
      queryFn: async () => (await api.wealth.overview()).data,
      staleTime: 60_000,
    });
  }, 2000);
}
