import { memo, useEffect, useRef, type ReactNode } from 'react';
import { haptic, useLongPressMenu, type ActionItem } from '@/native';
import { Icon, IconTile, Money, cx, formatMoney } from '@/ui';
import { type Move, isBanked, isTransfer, needsReview, signed } from './model';

/* ------------------------------------------------------------------ swipe */
export interface SwipeAction { id: string; label: string; icon: string; tone: 'danger' | 'accent' | 'gray'; run: () => void }
const W = 76;
let closeOpen: (() => void) | null = null;

export function SwipeRow({ children, leading = [], trailing = [], disabled }: { children: ReactNode; leading?: SwipeAction[]; trailing?: SwipeAction[]; disabled?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const fg = useRef<HTMLDivElement>(null);
  const cfg = useRef({ leading, trailing, disabled });
  cfg.current = { leading, trailing, disabled };

  useEffect(() => {
    const el = root.current, f = fg.current;
    if (!el || !f) return;
    let x0 = 0, y0 = 0, t0 = 0, base = 0, dx = 0, mode: 'idle' | 'h' | 'v' = 'idle', active = false, open = 0, moved = false;
    const set = (x: number, anim: boolean) => {
      f.style.transition = anim ? 'transform 320ms var(--ease-spring)' : 'none';
      f.style.transform = x ? `translate3d(${x}px,0,0)` : '';
      el.dataset.side = x > 0 ? 'l' : x < 0 ? 'r' : '';
      el.style.setProperty('--sw', String(Math.abs(x)));
    };
    const close = () => { open = 0; set(0, true); if (closeOpen === close) closeOpen = null; };
    const start = (e: TouchEvent) => {
      if (cfg.current.disabled || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX < 24) return; // leave the screen edge to back-swipe
      if (closeOpen && closeOpen !== close) closeOpen();
      x0 = t.clientX; y0 = t.clientY; t0 = performance.now(); base = open; dx = base; mode = 'idle'; active = true; moved = false;
    };
    const move = (e: TouchEvent) => {
      if (!active) return;
      const t = e.touches[0];
      const ddx = t.clientX - x0, ddy = t.clientY - y0;
      if (mode === 'idle') {
        if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return;
        mode = Math.abs(ddx) > Math.abs(ddy) * 1.2 ? 'h' : 'v';
        if (mode === 'h' && (cfg.current.leading.length + cfg.current.trailing.length === 0)) mode = 'v';
      }
      if (mode !== 'h') return;
      if (e.cancelable) e.preventDefault();
      moved = true;
      const maxR = cfg.current.trailing.length * W, maxL = cfg.current.leading.length * W;
      let x = base + ddx;
      const over = (v: number, max: number) => (v > max ? max + (v - max) * 0.35 : v);
      x = x < 0 ? -over(-x, Math.max(maxR, 1) * 2.4) : over(x, Math.max(maxL, 1) * 2.4);
      if (x < 0 && !maxR) x = 0;
      if (x > 0 && !maxL) x = 0;
      dx = x; set(x, false);
    };
    const end = () => {
      if (!active) return;
      active = false;
      if (mode !== 'h') return;
      const v = (dx - base) / Math.max(1, performance.now() - t0);
      const maxR = cfg.current.trailing.length * W, maxL = cfg.current.leading.length * W;
      const full = el.offsetWidth * 0.6;
      if (dx < 0) {
        if (-dx > full || (v < -0.9 && -dx > maxR * 0.8)) { haptic('medium'); const a = cfg.current.trailing[cfg.current.trailing.length - 1]; close(); a?.run(); return; }
        if (-dx > maxR * 0.45 || v < -0.4) { open = -maxR; set(open, true); closeOpen = close; haptic('light'); return; }
      } else if (dx > 0) {
        if (dx > full || (v > 0.9 && dx > maxL * 0.8)) { haptic('medium'); const a = cfg.current.leading[0]; close(); a?.run(); return; }
        if (dx > maxL * 0.45 || v > 0.4) { open = maxL; set(open, true); closeOpen = close; haptic('light'); return; }
      }
      close();
    };
    const click = (e: MouseEvent) => {
      if (moved || open) { e.stopPropagation(); e.preventDefault(); if (open && !moved) close(); moved = false; }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('click', click, true);
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end); el.removeEventListener('click', click, true);
      if (closeOpen === close) closeOpen = null;
    };
  }, []);

  const btn = (a: SwipeAction) => (
    <button key={a.id} type="button" className={`mv-sw-btn tone-${a.tone}`} aria-label={a.label} tabIndex={-1} onClick={(e) => { e.stopPropagation(); a.run(); }}>
      <Icon name={a.icon} size={22} /><span className="t-caption">{a.label}</span>
    </button>
  );
  return (
    <div ref={root} className="mv-swipe">
      {leading.length > 0 && <div className="mv-sw-side is-l" style={{ width: leading.length * W }}>{leading.map(btn)}</div>}
      {trailing.length > 0 && <div className="mv-sw-side is-r" style={{ width: trailing.length * W }}>{trailing.map(btn)}</div>}
      <div ref={fg} className="mv-sw-fg">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ row */
export interface MoveRowProps {
  m: Move;
  selecting: boolean;
  selected: boolean;
  onOpen: (m: Move) => void;
  onToggle: (m: Move) => void;
  menu: (m: Move) => ActionItem[];
  swipe: (m: Move) => { leading: SwipeAction[]; trailing: SwipeAction[] };
}

export const MoveRow = memo(function MoveRow({ m, selecting, selected, onOpen, onToggle, menu, swipe }: MoveRowProps) {
  const lp = useLongPressMenu(() => (selecting ? [] : menu(m)));
  const transfer = isTransfer(m);
  const sub = [m.transferTo ? `${m.accountName} → ${m.transferTo}` : m.accountName, transfer ? 'Giroconto' : m.categoryName, ...m.tags].filter(Boolean).join(' · ');
  const value = transfer ? 0 : signed(m);
  const sw = selecting ? { leading: [], trailing: [] } : swipe(m);
  const desktopActs = selecting ? [] : [...sw.leading, ...sw.trailing];
  const label = `${m.title}, ${formatMoney(signed(m), { currency: m.accountCurrency || 'EUR' })}, ${sub}`;
  return (
    <SwipeRow disabled={selecting} leading={sw.leading} trailing={sw.trailing}>
      <div role="listitem" className={cx('mv-row', selected && 'is-selected')} {...lp}>
        <button type="button" className="mv-row-btn pressable-row" aria-label={label} aria-pressed={selecting ? selected : undefined} onClick={() => (selecting ? onToggle(m) : onOpen(m))}>
          <span className={cx('mv-check', selecting && 'is-shown', selected && 'is-on')} aria-hidden><Icon name="Check" size={14} strokeWidth={3} /></span>
          <IconTile icon={transfer ? 'ArrowLeftRight' : m.categoryIcon || 'Tag'} color={transfer ? 'gray' : m.categoryColor} seed={m.categoryId} size={36} circle />
          <span className="mv-row-main">
            <span className="mv-row-title t-body">
              <span className="t-truncate">{m.title}</span>
              {needsReview(m) && <span className="mv-flag is-review" role="img" aria-label="Da rivedere" />}
              {m.pending && <Icon name="WifiOff" size={13} className="mv-flag-ico" label="In attesa di sync" />}
              {isBanked(m) && !m.pending && <Icon name="Landmark" size={12} className="mv-flag-ico" label="Da banca" />}
            </span>
            <span className="t-footnote t-label-2 t-truncate">{sub}</span>
          </span>
          <span className="mv-row-dt-col mv-row-dt-acc t-footnote t-label-2 t-truncate">{m.transferTo ? `${m.accountName} → ${m.transferTo}` : m.accountName ?? '—'}</span>
          <span className="mv-row-dt-col mv-row-dt-cat t-footnote t-label-2 t-truncate">{transfer ? 'Giroconto' : m.categoryName ?? '—'}{m.tags.length ? ` · ${m.tags.join(', ')}` : ''}</span>
          <span className="mv-row-amt">
            <Money value={value} currency={m.accountCurrency || 'EUR'} sign="auto" colored={!transfer && value > 0} className={cx('t-body', transfer && 't-label-2')} />
            {m.originalCurrency && m.originalAmount ? <span className="t-caption t-label-2 tabular">{formatMoney(m.originalAmount, { currency: m.originalCurrency, sign: 'never' })}</span> : null}
          </span>
        </button>
        {desktopActs.length > 0 && (
          <div className="mv-row-dt-actions" aria-label="Azioni rapide">
            {desktopActs.map((a) => (
              <button
                key={a.id}
                type="button"
                className={cx('mv-dt-act', a.tone === 'danger' && 'is-danger')}
                aria-label={a.label}
                title={a.label}
                onClick={(e) => { e.stopPropagation(); a.run(); }}
              >
                <Icon name={a.icon} size={15} />
              </button>
            ))}
          </div>
        )}
      </div>
    </SwipeRow>
  );
});
