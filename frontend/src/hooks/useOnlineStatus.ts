import { useSyncExternalStore } from 'react';
import { getIsOnline, subscribeOnline, checkRealOnlineStatus } from '@/lib/connectivity';

export { getIsOnline, checkRealOnlineStatus };

/** true unless the server was proven unreachable by repeated pings (see lib/connectivity). */
export function useOnlineStatus() {
  return useSyncExternalStore(subscribeOnline, getIsOnline, getIsOnline);
}
