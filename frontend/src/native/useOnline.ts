import { useOnlineStatus } from '@/hooks/useOnlineStatus';
export { getIsOnline } from '@/hooks/useOnlineStatus';
/** true when the server is really reachable (navigator.onLine + /health ping). */
export const useOnline = useOnlineStatus;
