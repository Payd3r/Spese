/** Public API for feature agents. See docs/redesign/04-APP-API.md */
export { registerRoute, type RouteDef, type RouteProps, type TabId } from './nav/registry';
export { useNav, useRoute, useScreenActive, nav } from './nav/store';
export { openNewTransaction, registerNewTransaction, setTabBadge, type NewKind } from './quick';
export { openSyncSheet } from './sheets/SyncSheet';
export { openInstallSheet, isStandalone, isIOS } from './sheets/InstallSheet';
export { usePwaUpdate, checkForUpdate, openUpdateSheet, APP_VERSION, APP_BUILD } from './pwa';
export { SyncIndicator } from './SyncIndicator';
export { useIsDesktop, isDesktopViewport } from './useIsDesktop';
export * from '@/native';
