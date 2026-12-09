import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { SheetCtx, sheetApis, removeSheet } from './store';
import { popLayer } from '../history';
import { haptic } from '../haptics';
import { useKeyboard } from '../keyboard';

export type Detent = 'medium' | 'large' | 'auto';

export interface SheetProps {
  /** medium (~55%), large (almost full), auto (content height, capped at large). Default 'auto'. */
  detent?: Detent;
  /** medium sheets can be dragged up to large (default true) */
  expandable?: boolean;
  title?: ReactNode;
  /** header slots (e.g. <Button plain>Annulla</Button> / <Button>Salva</Button>) */
  leading?: ReactNode;
  trailing?: ReactNode;
  /** sticky footer (CTA); stays above the keyboard */
  footer?: ReactNode;
  children?: ReactNode;
  /** return false (or resolve false) to block a USER dismiss (drag/scrim/Esc/back). Typical: confirmDiscard(). */
  onDismissAttempt?: () => boolean | void | Promise<boolean | void>;
  /** false = no drag/scrim/Esc dismissal at all */
  dismissible?: boolean;
  hideGrabber?: boolean;
  /** body is not a scroll container (content manages its own scroll) */
  noScroll?: boolean;
  /** called once the sheet is fully removed */
  onClosed?: () => void;
  className?: string;
  bodyClassName?: string;
  'aria-label'?: string;
}

const rubber = (x: number, d = 120) => (x * d) / (x + d);
const CLOSE_MS = 380;

export function Sheet(props: SheetProps) {
  const {
    detent: detentProp = 'auto', expandable = true, title, leading, trailing, footer, children,
    onDismissAttempt, dismissible = true, hideGrabber, noScroll, onClosed, className, bodyClassName,
  } = props;
  const ctx = useContext(SheetCtx);
  if (!ctx) throw new Error('<Sheet> must be rendered via present()');
  const { id, covered, isTop } = ctx;

  const layerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'enter' | 'open' | 'closing'>('enter');
  const [detent, setDetent] = useState<Detent>(detentProp);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const kb = useKeyboard();

  const latest = useRef({ onDismissAttempt, dismissible, detent, expandable, onClosed });
  latest.current = { onDismissAttempt, dismissible, detent, expandable, onClosed };

  // keyboard => full height (never a cramped medium sheet)
  useEffect(() => { if (kb.open && detent === 'medium' && isTop) setDetent('large'); }, [kb.open, detent, isTop]);

  const finish = useCallback(() => {
    popLayer(id);
    removeSheet(id);
    latest.current.onClosed?.();
  }, [id]);

  const close = useCallback(() => {
    if (phaseRef.current === 'closing') return;
    const a = document.activeElement as HTMLElement | null;
    if (a && panelRef.current?.contains(a)) a.blur();
    setPhase('closing');
    const p = panelRef.current;
    if (p) p.style.transform = '';
    window.setTimeout(finish, CLOSE_MS);
  }, [finish]);

  const attempt = useCallback(async () => {
    if (phaseRef.current === 'closing') return true;
    const l = latest.current;
    if (!l.dismissible) return false;
    if (l.onDismissAttempt) {
      const r = await l.onDismissAttempt();
      if (r === false) { haptic('error'); return false; }
    }
    close();
    return true;
  }, [close]);

  useLayoutEffect(() => {
    sheetApis.set(id, { attempt, close });
    return () => { sheetApis.delete(id); };
  }, [id, attempt, close]);

  // enter animation
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setPhase('open')));
    return () => cancelAnimationFrame(r);
  }, []);

  // focus management
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const p = panelRef.current;
    const t = window.setTimeout(() => {
      if (p && !p.contains(document.activeElement)) p.focus({ preventScroll: true });
    }, 60);
    return () => { window.clearTimeout(t); prev?.focus?.({ preventScroll: true }); };
  }, []);

  // Esc + Tab trap
  useEffect(() => {
    if (!isTop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); attempt(); }
      if (e.key === 'Tab' && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isTop, attempt]);

  // drag engine
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    type St = {
      y0: number; x0: number; t0: number; lastY: number; lastT: number; v: number;
      mode: 'idle' | 'drag' | 'scroll'; scroller: HTMLElement | null; inHead: boolean;
      base: number; expanding: boolean;
    };
    let st: St | null = null;
    const largeH = () => probeRef.current?.offsetHeight ?? panel.offsetHeight;

    const findScroller = (el: HTMLElement | null) => {
      while (el && el !== panel) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el;
        el = el.parentElement;
      }
      return null;
    };

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1 || phaseRef.current !== 'open') return;
      const t = e.touches[0];
      const target = e.target as HTMLElement;
      if (target.closest('[data-no-sheet-drag]')) return;
      st = {
        y0: t.clientY, x0: t.clientX, t0: performance.now(), lastY: t.clientY, lastT: performance.now(), v: 0,
        mode: 'idle', scroller: findScroller(target), inHead: !!target.closest('.nv-grabber-area,.nv-sheet-head'),
        base: panel.offsetHeight, expanding: false,
      };
    };
    const move = (e: TouchEvent) => {
      if (!st) return;
      const t = e.touches[0];
      const dy = t.clientY - st.y0;
      const now = performance.now();
      const dt = now - st.lastT;
      if (dt > 0) st.v = 0.7 * st.v + 0.3 * ((t.clientY - st.lastY) / dt);
      st.lastY = t.clientY; st.lastT = now;
      if (st.mode === 'idle') {
        if (Math.abs(dy) < 6 && Math.abs(t.clientX - st.x0) < 6) return;
        if (Math.abs(t.clientX - st.x0) > Math.abs(dy)) { st.mode = 'scroll'; return; }
        const L = latest.current;
        const canExpand = L.detent === 'medium' && L.expandable;
        const atTop = !st.scroller || st.scroller.scrollTop <= 0;
        if (st.inHead) st.mode = 'drag';
        else if (dy < 0 && canExpand) st.mode = 'drag';
        else if (dy > 0 && atTop) st.mode = 'drag';
        else st.mode = 'scroll';
        if (st.mode === 'drag') {
          st.expanding = dy < 0 && canExpand;
          panel.style.transition = 'none';
          if (dy > 0) { const a = document.activeElement as HTMLElement | null; if (a && /INPUT|TEXTAREA/.test(a.tagName)) a.blur(); }
        }
      }
      if (st.mode !== 'drag') return;
      if (e.cancelable) e.preventDefault();
      if (st.expanding && dy < 0) {
        const max = largeH();
        const h = st.base - dy;
        panel.style.height = `${h <= max ? h : max + rubber(h - max, 60)}px`;
        panel.style.transform = '';
      } else if (dy < 0) {
        panel.style.transform = `translateY(${-rubber(-dy, 50)}px)`;
      } else {
        // large with medium available: let the drag shrink freely; otherwise follow finger
        panel.style.transform = `translateY(${dy}px)`;
      }
    };
    const end = () => {
      if (!st) return;
      const s = st; st = null;
      if (s.mode !== 'drag') return;
      const dy = s.lastY - s.y0;
      const v = s.v;
      panel.style.transition = '';
      const L = latest.current;
      const reset = () => { panel.style.transform = ''; panel.style.height = ''; };
      if (s.expanding && dy < 0) {
        const go = -dy > 60 || v < -0.4;
        reset();
        setDetent(go ? 'large' : 'medium');
        if (go) haptic('light');
        return;
      }
      if (dy > 0) {
        const h = s.base;
        const canShrink = L.detent === 'large' && L.expandable && detentProp === 'medium';
        const fast = v > 0.6;
        if (canShrink && (dy > 80 || v > 0.4) && !(dy > h * 0.55 || v > 1.2)) {
          reset(); setDetent('medium'); haptic('light'); return;
        }
        if (dy > h * 0.3 || fast) {
          // dismiss: continue from current offset
          attempt().then((ok) => { if (!ok) reset(); });
          return;
        }
      }
      reset();
    };
    panel.addEventListener('touchstart', start, { passive: true });
    panel.addEventListener('touchmove', move, { passive: false });
    panel.addEventListener('touchend', end, { passive: true });
    panel.addEventListener('touchcancel', end, { passive: true });
    return () => {
      panel.removeEventListener('touchstart', start);
      panel.removeEventListener('touchmove', move);
      panel.removeEventListener('touchend', end);
      panel.removeEventListener('touchcancel', end);
    };
  }, [attempt, detentProp]);

  const cls = ['nv-sheet-layer', `is-${phase}`, covered ? 'is-covered' : '', isTop ? '' : 'is-under'].filter(Boolean).join(' ');
  const label = props['aria-label'] ?? (typeof title === 'string' ? title : undefined);

  return (
    <div ref={layerRef} className={cls} data-sheet-id={id} {...(!isTop ? ({ inert: '' } as object) : {})}>
      <div className="nv-scrim" onClick={() => attempt()} aria-hidden />
      <div className="nv-large-probe" ref={probeRef} aria-hidden />
      <div
        ref={panelRef}
        className={`nv-sheet glass ${className ?? ''}`}
        data-detent={detent}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        <div className="nv-grabber-area" style={hideGrabber ? { height: 12 } : undefined}>
          {!hideGrabber && <i className="nv-grabber" />}
        </div>
        {(title || leading || trailing) && (
          <header className="nv-sheet-head">
            <div className="nv-sheet-slot is-lead">{leading}</div>
            <h2 className="nv-sheet-title t-headline">{title}</h2>
            <div className="nv-sheet-slot is-trail">{trailing}</div>
          </header>
        )}
        <div className={`nv-sheet-body ${noScroll ? 'is-noscroll' : ''} ${bodyClassName ?? ''}`}>{children}</div>
        {footer && <div className="nv-sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}
