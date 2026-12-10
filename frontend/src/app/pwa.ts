import { registerSW } from 'virtual:pwa-register';
import { createStore } from '@/native/store';
import { hasPendingOperations } from '@/lib/db';
import { syncData } from '@/lib/sync';
import { getIsOnline } from '@/native/useOnline';
import { presentSheet } from '@/native/sheet/store';
import { createElement } from 'react';
import { UpdateSheet } from './sheets/UpdateSheet';

export const APP_VERSION = __APP_VERSION__;
export const APP_BUILD = __APP_BUILD__;

export const pwaStore = createStore({ needRefresh: false, checking: false, lastCheck: null as number | null, offlineReady: false });
let updateSW: ((reload?: boolean) => Promise<void>) | null = null;
let reg: ServiceWorkerRegistration | undefined;
let sheetOpen = false;
let dismissedThisSession = false;

export function openUpdateSheet() {
  if (sheetOpen) return;
  sheetOpen = true;
  presentSheet(createElement(UpdateSheet, { onClosed: () => { sheetOpen = false; } }));
}
export function snoozeUpdate() { dismissedThisSession = true; }

export function initPwa() {
  try { navigator.storage?.persist?.(); } catch { /* ignore */ }
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      pwaStore.set({ needRefresh: true });
      if (!dismissedThisSession) window.setTimeout(openUpdateSheet, 1200);
    },
    onOfflineReady() { pwaStore.set({ offlineReady: true }); },
    onRegisteredSW(_url, r) {
      reg = r;
      if (r) window.setInterval(() => { checkForUpdate().catch(() => undefined); }, 30 * 60 * 1000);
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate().catch(() => undefined);
  });
  checkForUpdate().catch(() => undefined);
}

/** Ask the browser for a new SW; resolves true if an update is ready to apply. */
export async function checkForUpdate(): Promise<boolean> {
  if (!reg) return pwaStore.get().needRefresh;
  pwaStore.set({ checking: true });
  try {
    await reg.update();
    // give the new worker a moment to install + fire onNeedRefresh
    for (let i = 0; i < 16 && !pwaStore.get().needRefresh && (reg.installing || reg.waiting); i++) {
      await new Promise((r) => setTimeout(r, 250));
    }
  } catch { /* offline */ }
  pwaStore.set({ checking: false, lastCheck: Date.now() });
  return pwaStore.get().needRefresh;
}

/** Flush the offline queue (best effort, 6s) then activate the new SW and reload. */
export async function applyUpdate() {
  try {
    if (getIsOnline() && (await hasPendingOperations())) {
      await Promise.race([syncData(), new Promise((r) => setTimeout(r, 6000))]);
    }
  } catch { /* keep going */ }
  // Safari standalone sometimes swallows workbox's reload: back it up with controllerchange + a timeout.
  let reloaded = false;
  const reload = () => { if (!reloaded) { reloaded = true; window.location.reload(); } };
  navigator.serviceWorker?.addEventListener('controllerchange', reload);
  window.setTimeout(reload, 4000);
  if (updateSW) await updateSW(true);
  else reload();
}

export function usePwaUpdate() {
  const s = pwaStore.use();
  return { ...s, version: APP_VERSION, build: APP_BUILD, check: checkForUpdate, apply: applyUpdate, present: openUpdateSheet };
}
