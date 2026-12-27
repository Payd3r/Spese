import { useRef } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronDown, HandCoins, Plus, RefreshCw, CloudOff } from 'lucide-react';
import { Avatar, Icon, Badge, cx } from '@/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import { useProfilePhoto } from '@/lib/profilePhoto';
import { manageRows } from '@/features/manage';
import { contextMenu } from '@/native/overlays';
import { goSidebar, navStore, switchTab } from './nav/store';
import type { TabId } from './nav/registry';
import { badgeStore, openNewTransaction, type NewKind } from './quick';
import { openSyncSheet } from './sheets/SyncSheet';
import { useIsDesktop } from './useIsDesktop';

const PRIMARY_NAV: Array<{ id: TabId; label: string; icon: string; path: string }> = [
  { id: 'today', label: 'Oggi', icon: 'TabToday', path: '/' },
  { id: 'moves', label: 'Movimenti', icon: 'TabMoves', path: '/moves' },
  { id: 'wealth', label: 'Patrimonio', icon: 'TabWealth', path: '/wealth' },
  { id: 'insights', label: 'Analisi', icon: 'TabInsights', path: '/insights' },
];

const SYSTEM_NAV = [
  { id: 'banks', label: 'Banche', icon: 'Landmark', path: '/more/banks' },
  { id: 'sync', label: 'Sincronizzazione', icon: 'RefreshCw', path: '/more/sync' },
  { id: 'ai', label: 'AI', icon: 'Sparkles', path: '/more/ai' },
  { id: 'more', label: 'Impostazioni', icon: 'Settings', path: '/more' },
];

const SETTINGS_PATHS = ['/more/notifications', '/more/security', '/more/appearance', '/more/about', '/more/privacy'];

function isPathActive(target: string, activeTab: TabId, currentPath: string) {
  const path = currentPath.split('?')[0];
  if (target === '/') return activeTab === 'today';
  if (target === '/moves') return activeTab === 'moves';
  if (target === '/wealth') return activeTab === 'wealth';
  if (target === '/insights') return activeTab === 'insights';
  if (target === '/more') return activeTab === 'more' && (path === '/more' || SETTINGS_PATHS.some((p) => path.startsWith(p)));
  return activeTab === 'more' && path.startsWith(target);
}

export function DesktopSidebar() {
  const isDesktop = useIsDesktop();
  const activeTab = navStore.use((s) => s.active);
  const currentPath = navStore.use((s) => {
    const st = s.stacks[s.active];
    return st[st.length - 1]?.path ?? '/';
  });
  const badges = badgeStore.use();
  const { user, email } = useAuth();
  const sync = useSync();
  const photo = useProfilePhoto();
  const splitRef = useRef<HTMLDivElement>(null);

  if (!isDesktop) return null;

  const displayName = user?.name || user?.email || email || 'Utente';
  const displayEmail = user?.email || email || '';
  const profileActive = activeTab === 'more' && currentPath.split('?')[0] === '/more/profile';

  const openQuickMenu = async () => {
    const el = splitRef.current;
    if (!el) return;
    const id = await contextMenu({
      anchor: el,
      preview: false,
      matchWidth: true,
      align: 'left',
      actions: [
        { id: 'expense', label: 'Nuova spesa', icon: <ArrowUpRight size={16} /> },
        { id: 'income', label: 'Nuova entrata', icon: <ArrowDownLeft size={16} /> },
        { id: 'loan', label: 'Nuovo prestito', icon: <HandCoins size={16} /> },
      ],
    });
    if (id) openNewTransaction(id as NewKind);
  };

  const showSyncStatus = sync.isSyncing || !sync.isFullyOnline || sync.hasPending;
  const syncLabel = sync.isSyncing
    ? 'Sincronizzazione…'
    : !sync.isFullyOnline
      ? sync.hasPending ? `Offline · ${sync.pendingCount} in coda` : 'Offline'
      : `${sync.pendingCount} in attesa`;

  return (
    <aside className="dt-sidebar" aria-label="Navigazione desktop">
      <div className="dt-brand">
        <button type="button" className="dt-brand-btn" onClick={() => switchTab('today')} aria-label="Vai a Oggi">
          <span className="dt-brand-mark" aria-hidden><Icon name="AppLogo" size={22} strokeWidth={1.85} /></span>
          <span className="dt-brand-text">
            <span className="dt-brand-title">Tracking Spese</span>
          </span>
        </button>
      </div>

      <div ref={splitRef} className="dt-cta-split">
        <button type="button" className="dt-cta-main" onClick={() => openNewTransaction('expense')}>
          <Plus size={17} strokeWidth={2.3} aria-hidden />
          <span>Nuovo</span>
          <kbd className="dt-kbd" aria-hidden>N</kbd>
        </button>
        <button
          type="button"
          className="dt-cta-more"
          aria-label="Scegli tipo movimento"
          aria-haspopup="menu"
          onClick={openQuickMenu}
        >
          <ChevronDown size={15} strokeWidth={2.2} aria-hidden />
        </button>
      </div>

      <nav className="dt-nav" aria-label="Sezioni">
        <div className="dt-nav-group">
          {PRIMARY_NAV.map((item) => {
            const on = isPathActive(item.path, activeTab, currentPath);
            const b = badges[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className={cx('dt-nav-item', on && 'is-active')}
                aria-current={on ? 'page' : undefined}
                onClick={() => switchTab(item.id)}
              >
                <span className="dt-nav-ico" aria-hidden><Icon name={item.icon} size={19} strokeWidth={1.85} /></span>
                <span className="dt-nav-label">{item.label}</span>
                {!!b && <span className="dt-nav-badge">{b > 99 ? '99+' : b}</span>}
              </button>
            );
          })}
        </div>

        <div className="dt-nav-group">
          <div className="dt-nav-heading">Gestione</div>
          {manageRows.map((item) => {
            const on = isPathActive(item.route, activeTab, currentPath);
            return (
              <button
                key={item.id}
                type="button"
                className={cx('dt-nav-item is-compact', on && 'is-active')}
                aria-current={on ? 'page' : undefined}
                onClick={() => goSidebar(item.route)}
              >
                <span className="dt-nav-ico" aria-hidden><Icon name={item.icon} size={16} strokeWidth={1.85} /></span>
                <span className="dt-nav-label">{item.title}</span>
              </button>
            );
          })}
        </div>

        <div className="dt-nav-group">
          <div className="dt-nav-heading">Sistema</div>
          {SYSTEM_NAV.map((item) => {
            const on = isPathActive(item.path, activeTab, currentPath);
            return (
              <button
                key={item.id}
                type="button"
                className={cx('dt-nav-item is-compact', on && 'is-active')}
                aria-current={on ? 'page' : undefined}
                onClick={() => goSidebar(item.path)}
              >
                <span className="dt-nav-ico" aria-hidden><Icon name={item.icon} size={16} strokeWidth={1.85} /></span>
                <span className="dt-nav-label">{item.label}</span>
                {item.id === 'sync' && sync.hasPending && <Badge tone="warning">{sync.pendingCount}</Badge>}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="dt-sidebar-foot">
        {showSyncStatus && (
          <button
            type="button"
            className={cx('dt-sync-pill', sync.isSyncing && 'is-syncing', (!sync.isFullyOnline || sync.hasPending) && 'is-warn')}
            onClick={openSyncSheet}
            aria-label={`Stato sincronizzazione: ${syncLabel}`}
          >
            {sync.isFullyOnline || sync.isSyncing ? <RefreshCw size={14} strokeWidth={2} aria-hidden /> : <CloudOff size={14} strokeWidth={2} aria-hidden />}
            <span className="t-truncate">{syncLabel}</span>
          </button>
        )}

        <button
          type="button"
          className={cx('dt-profile', profileActive && 'is-active')}
          onClick={() => goSidebar('/more/profile')}
          aria-current={profileActive ? 'page' : undefined}
        >
          <Avatar name={displayName} size={32} src={photo} />
          <span className="dt-profile-txt">
            <span className="dt-profile-name t-truncate">{displayName}</span>
            {displayEmail && displayEmail !== displayName && <span className="dt-profile-mail t-truncate">{displayEmail}</span>}
          </span>
        </button>
      </div>
    </aside>
  );
}
