import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { haptic } from './haptics';

const THRESHOLD = 72;
const HOLD = 54;

/**
 * Attach pull-to-refresh to any scroll container.
 * Returns {pull (px, resisted), refreshing, progress 0..1}. Render <PullSpinner/> and translate content with `pull`.
 */
export function usePullToRefresh(scrollRef: RefObject<HTMLElement>, onRefresh?: () => Promise<unknown> | void, enabled = true) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;
  const busy = useRef(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !enabled || !onRefresh) return;
    let y0 = 0, x0 = 0, active = false, armed = false, crossed = false, cur = 0;
    const start = (e: TouchEvent) => {
      if (busy.current || e.touches.length !== 1) return;
      armed = el.scrollTop <= 0 && e.touches[0].clientX > 28;
      active = false; crossed = false; cur = 0;
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
    };
    const move = (e: TouchEvent) => {
      if (!armed || busy.current) return;
      if (document.documentElement.classList.contains('nav-swiping')) { armed = false; active = false; setPull(0); return; }
      const dy = e.touches[0].clientY - y0;
      if (!active) {
        if (dy > 8 && dy > Math.abs(e.touches[0].clientX - x0) && el.scrollTop <= 0) active = true;
        else if (dy < -4) { armed = false; return; }
        else return;
      }
      if (e.cancelable) e.preventDefault();
      cur = Math.min(140, (dy - 8) * 0.5);
      if (cur < 0) cur = 0;
      if (!crossed && cur >= THRESHOLD) { crossed = true; haptic('light'); }
      else if (crossed && cur < THRESHOLD) crossed = false;
      setPull(cur);
    };
    const end = async () => {
      if (!active) return;
      active = false; armed = false;
      if (cur >= THRESHOLD) {
        busy.current = true; setRefreshing(true); setPull(HOLD);
        try { await cb.current?.(); } catch { /* handled by caller */ }
        haptic('success');
        busy.current = false; setRefreshing(false);
      }
      setPull(0);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end);
    };
  }, [scrollRef, enabled, !!onRefresh]);

  return { pull, refreshing, progress: Math.min(1, pull / THRESHOLD), dragging: pull > 0 && !refreshing };
}

export function PullSpinner({ progress, refreshing }: { progress: number; refreshing: boolean }) {
  return (
    <div className="nv-ptr-spin" style={{ opacity: refreshing ? 1 : Math.min(1, progress * 1.2) }} aria-hidden>
      <svg viewBox="0 0 24 24" width="22" height="22" className={refreshing ? 'is-spinning' : ''} style={refreshing ? undefined : { transform: `rotate(${progress * 270}deg)` }}>
        <circle cx="12" cy="12" r="9" fill="none" stroke="var(--label-2)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="42 100" />
      </svg>
    </div>
  );
}

/** Scroll container with pull-to-refresh built in (use when not using ui `Page onRefresh`). */
export function PullToRefresh({ onRefresh, children, className, style }: { onRefresh: () => Promise<unknown> | void; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const { pull, refreshing, progress, dragging } = usePullToRefresh(ref, onRefresh);
  return (
    <div className={`nv-ptr ${className ?? ''}`} style={style}>
      <div className="nv-ptr-gap" style={{ height: pull, transition: dragging ? 'none' : undefined }}><PullSpinner progress={progress} refreshing={refreshing} /></div>
      <div ref={ref} className="nv-ptr-scroll">
        {children}
      </div>
    </div>
  );
}
