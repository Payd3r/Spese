/**
 * Single source of truth for "is the server really reachable".
 *
 * Why not navigator.onLine: in iOS standalone it flips to false spuriously (radio
 * wake-ups, Wi-Fi/LTE handover, resume from background) and `online`/`offline` events are
 * unreliable. A single failed request (timeout on a cold radio) must NEVER flip the app
 * to offline either.
 *
 * Rules:
 *  - state is `online` until a probe round proves otherwise;
 *  - a probe round = up to 3 pings to /api/app/info (6s timeout, backoff 0/1.2/2.5s);
 *    offline only when 2 of them fail (stops early on the first success);
 *  - ANY successful HTTP response (probe or app request, also 4xx/5xx) => online immediately;
 *  - network errors on app requests, `offline` events and navigator.onLine=false only
 *    *trigger* a (debounced) probe round, they never set the state themselves;
 *  - while offline: probe every 8s; while online: light probe every 60s (skipped if a
 *    request succeeded recently), and on foreground only after >30s of silence.
 */

export const PING_URL = '/api/app/info';
const PING_TIMEOUT_MS = 6000;
const BACKOFF_MS = [0, 1200, 2500];
const FAILS_TO_GO_OFFLINE = 2;
const OFFLINE_POLL_MS = 8000;
const ONLINE_POLL_MS = 60_000;
const FRESH_MS = 30_000;

type Listener = (online: boolean) => void;
const listeners = new Set<Listener>();
let online = true;
let lastOk = Date.now();
let probing: Promise<boolean> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastTrigger = 0;

export function getIsOnline() { return online; }
export function subscribeOnline(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; }

function set(v: boolean) {
  if (online === v) return;
  online = v;
  listeners.forEach((l) => l(v));
  schedule();
}

/** Call whenever any HTTP response (any status) came back from our server. */
export function reportReachable() {
  lastOk = Date.now();
  set(true);
}

/** Call on a network-level failure of an app request: verifies with a probe, never flips state itself. */
export function reportSuspect() {
  if (Date.now() - lastTrigger < 2000) return;
  lastTrigger = Date.now();
  void probe();
}

async function ping(): Promise<boolean> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), PING_TIMEOUT_MS);
  try {
    // cache-buster + no-store: the SW/HTTP cache must never answer for us
    const r = await fetch(`${PING_URL}?_=${Date.now()}`, { method: 'GET', cache: 'no-store', signal: ctrl.signal });
    return ![502, 503, 504].includes(r.status); // gateway errors = backend down
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run a probe round (deduplicated). Resolves to the resulting online state. */
export function probe(): Promise<boolean> {
  if (probing) return probing;
  probing = (async () => {
    let fails = 0;
    for (let i = 0; i < BACKOFF_MS.length; i++) {
      if (BACKOFF_MS[i]) await sleep(BACKOFF_MS[i]);
      if (await ping()) { reportReachable(); return true; }
      if (++fails >= FAILS_TO_GO_OFFLINE) break;
    }
    set(false);
    return false;
  })().finally(() => { probing = null; });
  return probing;
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    if (document.visibilityState === 'visible' && (!online || Date.now() - lastOk > FRESH_MS)) await probe();
    schedule();
  }, online ? ONLINE_POLL_MS : OFFLINE_POLL_MS);
}

/** Exposed for the legacy callers (focus, manual retry). */
export const checkRealOnlineStatus = probe;

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { void probe(); });
  window.addEventListener('offline', () => { reportSuspect(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastOk > FRESH_MS) void probe();
  });
  schedule();
}
