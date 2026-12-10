import { QueryClient, type Query } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { get, set, del, createStore } from 'idb-keyval';
import { subscribeOnline } from './connectivity';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Defaults: data is shown instantly from the persisted cache (stale-while-revalidate) and
 * refreshed in the background. networkMode 'always': react-query must not pause on the
 * (unreliable in iOS standalone) navigator.onLine; real reachability lives in lib/connectivity.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 7 * DAY, // must be >= persister maxAge
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: 1,
      retryDelay: (n) => Math.min(1000 * 2 ** n, 8000),
      networkMode: 'always',
    },
    mutations: { networkMode: 'always' },
  },
});

// When the server becomes reachable again, retry whatever failed while it was down
// (error states would otherwise wait for a manual "Riprova").
subscribeOnline((on) => {
  if (on) void queryClient.refetchQueries({ type: 'active', predicate: (q) => q.state.status === 'error' });
});

// Staleness by kind of data (feature hooks may still override per query).
queryClient.setQueryDefaults(['accounts'], { staleTime: 5 * 60_000 });
queryClient.setQueryDefaults(['categories'], { staleTime: 10 * 60_000 });
queryClient.setQueryDefaults(['tags'], { staleTime: 10 * 60_000 });
queryClient.setQueryDefaults(['manage'], { staleTime: 60_000 });
queryClient.setQueryDefaults(['wealth'], { staleTime: 60_000 });
queryClient.setQueryDefaults(['analytics'], { staleTime: 60_000 });
queryClient.setQueryDefaults(['transactions'], { staleTime: 20_000 });

const idbStore = typeof indexedDB !== 'undefined' ? createStore('tracking-spese-rq', 'cache') : undefined;
const storage = {
  getItem: (k: string) => get<string>(k, idbStore).then((v) => v ?? null),
  setItem: (k: string, v: string) => set(k, v, idbStore),
  removeItem: (k: string) => del(k, idbStore),
};

const KEY = 'rq-cache-v1';
export const persister = createAsyncStoragePersister({ storage, key: KEY, throttleTime: 1500 });

export const PERSIST_MAX_AGE = 7 * DAY;
/** Bump to invalidate every persisted cache after a breaking data-shape change. */
export const PERSIST_BUSTER = '2';

/** Only successful, non-volatile queries are persisted. */
export function shouldPersist(q: Query) {
  if (q.state.status !== 'success') return false;
  const root = String(q.queryKey[0]);
  return root !== 'review' && root !== 'reviewCount';
}

/** Wipe in-memory + persisted data (logout / 401): the cache holds the user's financial data. */
export async function clearQueryCache() {
  queryClient.clear();
  try { await persister.removeClient(); } catch { /* ignore */ }
}
