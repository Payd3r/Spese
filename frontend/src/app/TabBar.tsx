import { Plus, HandCoins, ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from 'lucide-react';
import { Icon } from '@/ui/Icon';
import { useRef } from 'react';
import { navStore, switchTab } from './nav/store';
import { TABS, type TabId } from './nav/registry';
import { badgeStore, openNewTransaction, type NewKind } from './quick';
import { haptic } from '@/native/haptics';
import { contextMenu } from '@/native/overlays';

/** Icon + label are ALWAYS rendered for every tab (iOS 26 tab bar): the active state only changes color/background. */
const META: Record<TabId, { label: string; icon: string }> = {
  today: { label: 'Oggi', icon: 'TabToday' },
  moves: { label: 'Movimenti', icon: 'TabMoves' },
  wealth: { label: 'Patrimonio', icon: 'TabWealth' },
  insights: { label: 'Analisi', icon: 'TabInsights' },
  more: { label: 'Altro', icon: 'TabMore' },
};

export function TabBar() {
  const active = navStore.use((s) => s.active);
  const badges = badgeStore.use();
  const addRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<number>();
  const longFired = useRef(false);

  const startLong = () => {
    longFired.current = false;
    timer.current = window.setTimeout(async () => {
      longFired.current = true;
      haptic('medium');
      const el = addRef.current;
      if (!el) return;
      const id = await contextMenu({
        anchor: el, preview: false,
        actions: [
          { id: 'expense', label: 'Spesa', icon: <ArrowUpRight size={18} /> },
          { id: 'income', label: 'Entrata', icon: <ArrowDownLeft size={18} /> },
          { id: 'transfer', label: 'Giroconto', icon: <ArrowLeftRight size={18} /> },
          { id: 'loan', label: 'Prestito', icon: <HandCoins size={18} /> },
        ],
      });
      if (id) openNewTransaction(id as NewKind);
    }, 450);
  };
  const endLong = () => window.clearTimeout(timer.current);

  return (
    <nav className="nv-tabbar" aria-label="Navigazione principale">
      <div className="nv-tabbar-pill glass" role="tablist">
        {TABS.map((t) => {
          const { label, icon } = META[t];
          const b = badges[t];
          const on = active === t;
          return (
            <button
              key={t} role="tab" aria-selected={on} aria-label={b ? `${label}, ${b} da vedere` : label}
              className={`nv-tab ${on ? 'is-active' : ''}`}
              onClick={() => { haptic('selection'); switchTab(t); }}
            >
              <span className="nv-tab-ico">
                <Icon name={icon} size={24} strokeWidth={1.75} />
                {!!b && <span className="nv-badge">{b > 99 ? '99+' : b}</span>}
              </span>
              <span className="nv-tab-label">{label}</span>
            </button>
          );
        })}
      </div>
      <button
        ref={addRef}
        className="nv-tab-add glass"
        aria-label="Nuovo movimento"
        onTouchStart={startLong} onTouchMove={endLong} onTouchEnd={endLong} onTouchCancel={endLong}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (longFired.current) { longFired.current = false; return; } haptic('light'); openNewTransaction('expense'); }}
      >
        <Plus size={26} strokeWidth={2.2} />
      </button>
    </nav>
  );
}

