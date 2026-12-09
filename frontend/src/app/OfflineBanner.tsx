import { useSync } from '@/contexts/SyncContext';
import { openSyncSheet } from './sheets/SyncSheet';

/** Floating glass pill above the tab bar: offline / syncing / pending. */
export function OfflineBanner() {
  const { isFullyOnline, isSyncing, pendingCount, hasPending } = useSync();
  const on = !isFullyOnline || isSyncing || hasPending;
  const text = isSyncing ? 'Sincronizzazione…'
    : !isFullyOnline ? (hasPending ? `Offline · ${pendingCount} in coda` : 'Offline')
    : `${pendingCount} in attesa`;
  return (
    <button className={`nv-offline glass ${on ? 'is-on' : ''} ${isSyncing ? 'is-syncing' : ''}`} onClick={openSyncSheet} aria-hidden={!on} tabIndex={on ? 0 : -1}>
      <i className="dot" />{text}
    </button>
  );
}
