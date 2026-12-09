import { RefreshCw, CloudOff } from 'lucide-react';
import { useSync } from '@/contexts/SyncContext';
import { openSyncSheet } from './sheets/SyncSheet';
import { haptic } from '@/native/haptics';

/** Small global sync indicator for NavBar trailing slots: spins while syncing, dot when queue pending, cloud-off offline. */
export function SyncIndicator() {
  const { isSyncing, hasPending, isFullyOnline } = useSync();
  return (
    <button
      className={`nv-sync-ind ${isSyncing ? 'is-spinning' : ''}`}
      aria-label={isSyncing ? 'Sincronizzazione in corso' : hasPending ? 'Operazioni in attesa di sincronizzazione' : isFullyOnline ? 'Centro sincronizzazioni' : 'Offline'}
      onClick={() => { haptic('light'); openSyncSheet(); }}
    >
      {isFullyOnline || isSyncing ? <RefreshCw strokeWidth={1.75} /> : <CloudOff strokeWidth={1.75} />}
      {hasPending && !isSyncing && <i className="pip" />}
    </button>
  );
}
