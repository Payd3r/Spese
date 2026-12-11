import { Component, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { navStore, ScreenCtx, silentPops, pop, type Entry } from './store';
import { TABS, type TabId } from './registry';
import { haptic } from '@/native/haptics';

class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="nv-screen-msg">
        <div className="t-headline">Qualcosa è andato storto</div>
        <div className="t-footnote" style={{ color: 'var(--label-2)' }}>{this.state.err.message}</div>
        <button className="nv-link-btn" onClick={() => this.setState({ err: null })}>Riprova</button>
      </div>
    );
  }
}

function NotFound() {
  return (
    <div className="nv-screen-msg">
      <div className="t-title3">Pagina non trovata</div>
      <div className="t-footnote" style={{ color: 'var(--label-2)' }}>Questa schermata non esiste.</div>
    </div>
  );
}

function ScreenView({ entry, cls, tab, tabActive, isTop, depth }: {
  entry: Entry; cls: string; tab: TabId; tabActive: boolean; isTop: boolean; depth: number;
}) {
  const [entered, setEntered] = useState(!entry.animate);
  useLayoutEffect(() => {
    if (entry.animate) { const r = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true))); return () => cancelAnimationFrame(r); }
  }, [entry.animate]);
  const C = entry.def?.component;
  return (
    <div
      className={`nv-screen ${cls} ${entered ? '' : 'is-entering'}`}
      data-key={entry.key}
      {...(!(isTop && tabActive) ? ({ inert: '' } as object) : {})}
      aria-hidden={!(isTop && tabActive)}
    >
      <ScreenCtx.Provider value={{ entry, isTop, tabActive, tab, depth }}>
        <Boundary>
          <Suspense fallback={null}>
            {C ? <C params={entry.params} query={new URLSearchParams(entry.search)} {...(entry.props ?? {})} /> : <NotFound />}
          </Suspense>
        </Boundary>
      </ScreenCtx.Provider>
    </div>
  );
}

const W = () => window.innerWidth;

function TabStack({ tab }: { tab: TabId }) {
  const stack = navStore.use((s) => s.stacks[tab]);
  const active = navStore.use((s) => s.active === tab);
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<Entry[]>(stack);
  const [leaving, setLeaving] = useState<Entry[]>([]);

  // detect popped entries -> keep them around for the exit animation
  useLayoutEffect(() => {
    const gone = prev.current.filter((p) => !stack.some((s) => s.key === p.key) && !silentPops.has(p.key));
    prev.current.forEach((p) => silentPops.delete(p.key));
    prev.current = stack;
    if (gone.length && stack.length) {
      const g = gone[gone.length - 1];
      setLeaving((l) => [...l, g]);
      const t = window.setTimeout(() => setLeaving((l) => l.filter((x) => x.key !== g.key)), 380);
      return () => window.clearTimeout(t);
    }
  }, [stack]);

  // interactive swipe-back
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let st: null | { x0: number; y0: number; mode: 'idle' | 'drag'; top: HTMLElement; below: HTMLElement; v: number; lx: number; lt: number; dx: number } = null;
    const start = (e: TouchEvent) => {
      if (!activeRef.current || stackRef.current.length < 2 || e.touches.length !== 1) return;
      if (document.documentElement.classList.contains('sheet-open')) return;
      const t = e.touches[0];
      if (t.clientX > 24) return;
      const s = stackRef.current;
      const topEl = host.querySelector<HTMLElement>(`[data-key="${s[s.length - 1].key}"]`);
      const belowEl = host.querySelector<HTMLElement>(`[data-key="${s[s.length - 2].key}"]`);
      if (!topEl || !belowEl) return;
      st = { x0: t.clientX, y0: t.clientY, mode: 'idle', top: topEl, below: belowEl, v: 0, lx: t.clientX, lt: performance.now(), dx: 0 };
    };
    const apply = (dx: number) => {
      if (!st) return;
      const p = Math.min(1, Math.max(0, dx / W()));
      st.top.style.transform = `translate3d(${dx}px,0,0)`;
      st.below.style.transform = `translate3d(${-30 * (1 - p)}%,0,0)`;
      st.below.style.setProperty('--dim', String(0.18 * (1 - p)));
    };
    const move = (e: TouchEvent) => {
      if (!st) return;
      const t = e.touches[0];
      const dx = t.clientX - st.x0;
      if (st.mode === 'idle') {
        if (Math.abs(t.clientY - st.y0) > 12 && Math.abs(t.clientY - st.y0) > Math.abs(dx)) { st = null; return; }
        if (dx < 8) return;
        st.mode = 'drag';
        st.top.classList.add('is-dragging'); st.below.classList.add('is-dragging');
        st.below.style.visibility = 'visible';
        document.documentElement.classList.add('nav-swiping');
        const a = document.activeElement as HTMLElement | null; a?.blur?.();
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      st.v = 0.6 * st.v + 0.4 * ((t.clientX - st.lx) / Math.max(1, now - st.lt));
      st.lx = t.clientX; st.lt = now; st.dx = Math.max(0, dx);
      apply(st.dx);
    };
    const end = () => {
      if (!st) return;
      const s = st; st = null;
      if (s.mode !== 'drag') return;
      window.setTimeout(() => document.documentElement.classList.remove('nav-swiping'), 50);
      const commit = s.dx > W() * 0.4 || s.v > 0.5;
      s.top.classList.remove('is-dragging'); s.below.classList.remove('is-dragging');
      const clear = () => {
        [s.top, s.below].forEach((el) => { el.style.transform = ''; el.style.visibility = ''; el.style.removeProperty('--dim'); });
      };
      if (commit) {
        haptic('selection');
        s.top.style.transform = `translate3d(${W()}px,0,0)`;
        s.below.style.transform = 'translate3d(0,0,0)';
        s.below.style.setProperty('--dim', '0');
        window.setTimeout(() => { pop({ silent: true }); requestAnimationFrame(clear); }, 300);
      } else {
        s.top.style.transform = 'translate3d(0,0,0)';
        s.below.style.transform = 'translate3d(-30%,0,0)';
        s.below.style.setProperty('--dim', '0.18');
        window.setTimeout(clear, 320);
      }
    };
    host.addEventListener('touchstart', start, { passive: true });
    host.addEventListener('touchmove', move, { passive: false });
    host.addEventListener('touchend', end, { passive: true });
    host.addEventListener('touchcancel', end, { passive: true });
    return () => {
      host.removeEventListener('touchstart', start); host.removeEventListener('touchmove', move);
      host.removeEventListener('touchend', end); host.removeEventListener('touchcancel', end);
    };
  }, []);

  const n = stack.length;
  const all = [...leaving.filter((l) => !stack.some((s) => s.key === l.key)), ...stack];
  return (
    <div ref={ref} className={`nv-stack ${active ? 'is-active' : ''}`} data-tab={tab} {...(!active ? ({ inert: '' } as object) : {})}>
      {all.map((e) => {
        const i = stack.findIndex((s) => s.key === e.key);
        const cls = i < 0 ? 'is-leaving' : i === n - 1 ? 'is-top' : i === n - 2 ? 'is-below' : 'is-hidden';
        return <ScreenView key={e.key} entry={e} cls={`${cls} ${i === 0 ? 'is-root' : ''}`} tab={tab} tabActive={active} isTop={i === n - 1} depth={n} />;
      })}
    </div>
  );
}

export function NavHost() {
  const visited = navStore.use((s) => s.visited);
  return (
    <div className="nv-navhost">
      {TABS.filter((t) => visited.includes(t)).map((t) => <TabStack key={t} tab={t} />)}
    </div>
  );
}
