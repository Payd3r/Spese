import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createStore } from './store';
import { haptic } from './haptics';
import { popLayer, pushLayer } from './history';
import { Icon } from '@/ui/Icon';

/** Action icons may be a lucide name (string) or a ready node. */
const renderIcon = (i: ReactNode) => (typeof i === 'string' ? <Icon name={i} size={20} /> : i);

/* ------------------------------------------------------------------ types */
export interface ActionItem {
  id?: string;
  label: string;
  icon?: ReactNode | string;
  destructive?: boolean;
  disabled?: boolean;
  /** runs after the overlay closed */
  onSelect?: () => unknown;
}
export interface AlertButton { label: string; value?: string; style?: 'default' | 'cancel' | 'destructive'; }

type Overlay =
  | { id: string; kind: 'alert'; title: string; message?: string; buttons: AlertButton[]; resolve: (v: string | undefined) => void }
  | { id: string; kind: 'action'; title?: string; message?: string; actions: ActionItem[]; cancelLabel: string; resolve: (v: string | null) => void }
  | { id: string; kind: 'menu'; anchor: HTMLElement; rect: DOMRect; actions: ActionItem[]; preview: boolean; align?: 'left' | 'right'; width?: number; isPoint?: boolean; resolve: (v: string | null) => void };

const store = createStore<{ items: Overlay[] }>({ items: [] });
let seq = 1;
const nid = () => `ov-${seq++}`;

function add(o: Overlay) {
  store.set((s) => ({ items: [...s.items, o] }));
}
function remove(id: string) {
  popLayer(id);
  store.set((s) => ({ items: s.items.filter((o) => o.id !== id) }));
}

/* ------------------------------------------------------------ imperative API */
/** Alert with N buttons. Resolves with the pressed button's `value` (or label). */
export function alert(opts: { title: string; message?: string; buttons?: AlertButton[]; okLabel?: string }) {
  return new Promise<string | undefined>((resolve) => {
    add({
      id: nid(), kind: 'alert', title: opts.title, message: opts.message,
      buttons: opts.buttons ?? [{ label: opts.okLabel ?? 'OK', value: 'ok' }], resolve,
    });
  });
}

/** Yes/No dialog -> boolean. Use destructive for irreversible actions (prefer actionSheet for deletes). */
export async function confirm(opts: {
  title: string; message?: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean;
}) {
  const r = await alert({
    title: opts.title, message: opts.message,
    buttons: [
      { label: opts.cancelLabel ?? 'Annulla', value: 'cancel', style: 'cancel' },
      { label: opts.confirmLabel ?? 'Conferma', value: 'yes', style: opts.destructive ? 'destructive' : 'default' },
    ],
  });
  return r === 'yes';
}

/** iOS action sheet. Resolves with the chosen action's id (or index as string) or null if cancelled. */
export function actionSheet(opts: { title?: string; message?: string; actions: ActionItem[]; cancelLabel?: string }) {
  return new Promise<string | null>((resolve) => {
    add({ id: nid(), kind: 'action', title: opts.title, message: opts.message, actions: opts.actions, cancelLabel: opts.cancelLabel ?? 'Annulla', resolve });
  });
}

/** Standard "delete?" confirmation: destructive action sheet. true = confirmed. */
export async function confirmDestructive(opts: { title: string; message?: string; label?: string }) {
  const r = await actionSheet({ title: opts.title, message: opts.message, actions: [{ id: 'yes', label: opts.label ?? 'Elimina', destructive: true }] });
  return r === 'yes';
}

/** For Sheet.onDismissAttempt: ask to discard unsaved changes. Resolves true if the sheet may close. */
export async function confirmDiscard(opts: { title?: string; label?: string } = {}) {
  const r = await actionSheet({
    title: opts.title ?? 'Scartare le modifiche?',
    actions: [{ id: 'discard', label: opts.label ?? 'Scarta modifiche', destructive: true }],
    cancelLabel: 'Continua a modificare',
  });
  return r === 'discard';
}

/** Long-press style menu anchored to an element (or cursor point on desktop) with blurred backdrop on mobile and optional preview clone. */
export function contextMenu(opts: {
  anchor: HTMLElement;
  actions: ActionItem[];
  preview?: boolean;
  point?: { x: number; y: number };
  align?: 'left' | 'right';
  matchWidth?: boolean;
  width?: number;
}) {
  const anchorRect = opts.anchor.getBoundingClientRect();
  const rect = opts.point
    ? new DOMRect(opts.point.x, opts.point.y, 0, 0)
    : anchorRect;
  const width = opts.matchWidth ? Math.max(180, Math.round(anchorRect.width)) : opts.width;
  return new Promise<string | null>((resolve) => {
    add({
      id: nid(), kind: 'menu', anchor: opts.anchor, rect,
      actions: opts.actions, preview: opts.point ? false : (opts.preview ?? true),
      align: opts.align, width, isPoint: !!opts.point, resolve,
    });
  });
}

/**
 * Spread on a row to get a context menu on long-press (touch) or right-click (desktop):
 *   const lp = useLongPressMenu(() => [{label:'Modifica', onSelect}, ...]);  <div {...lp}>
 */
export function useLongPressMenu(getActions: () => ActionItem[], opts: { delay?: number; preview?: boolean } = {}) {
  const timer = useRef<number>();
  const pos = useRef({ x: 0, y: 0 });
  const ga = useRef(getActions);
  ga.current = getActions;
  const cancel = () => window.clearTimeout(timer.current);
  return {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      const el = e.currentTarget;
      pos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      cancel();
      timer.current = window.setTimeout(() => {
        const actions = ga.current();
        if (!actions.length) return;
        haptic('medium');
        const swallow = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
        window.addEventListener('click', swallow, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener('click', swallow, true), 700);
        contextMenu({ anchor: el, actions, preview: opts.preview });
      }, opts.delay ?? 420);
    },
    onTouchMove: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (Math.hypot(t.clientX - pos.current.x, t.clientY - pos.current.y) > 8) cancel();
    },
    onTouchEnd: cancel,
    onTouchCancel: cancel,
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      const desktop = window.matchMedia('(any-hover: hover) and (any-pointer: fine), (min-width: 1024px)').matches;
      if (!desktop) { e.preventDefault(); return; }
      const actions = ga.current();
      if (!actions.length) return;
      e.preventDefault();
      e.stopPropagation();
      contextMenu({ anchor: e.currentTarget, actions, preview: false, point: { x: e.clientX, y: e.clientY } });
    },
  };
}

/* -------------------------------------------------------------------- UI */
function useCloseAnim(onDone: () => void) {
  const [closing, setClosing] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true))); return () => cancelAnimationFrame(r); }, []);
  const close = (after?: () => void) => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => { onDone(); after?.(); }, 260);
  };
  return { cls: `${shown && !closing ? 'is-open' : ''} ${closing ? 'is-closing' : ''}`, close };
}

function useOverlayLayer(id: string, cancel: () => void) {
  const c = useRef(cancel);
  c.current = cancel;
  useEffect(() => {
    pushLayer(id, () => c.current());
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') c.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [id]);
}

function AlertView({ o }: { o: Extract<Overlay, { kind: 'alert' }> }) {
  const { cls, close } = useCloseAnim(() => remove(o.id));
  const cancelBtn = o.buttons.find((b) => b.style === 'cancel');
  useOverlayLayer(o.id, () => { if (cancelBtn || o.buttons.length === 1) pick(cancelBtn ?? o.buttons[0]); });
  const pick = (b: AlertButton) => { haptic('selection'); close(() => o.resolve(b.value ?? b.label)); };
  // side-by-side only when both labels fit in half of the 270px alert; long labels stack (iOS behaviour)
  const row = o.buttons.length === 2 && o.buttons.every((b) => b.label.length <= 12);
  return (
    <div className={`nv-ov nv-alert-wrap ${cls}`} role="alertdialog" aria-modal="true" aria-label={o.title}>
      <div className="nv-scrim" />
      <div className="nv-alert glass">
        <div className="nv-alert-text">
          <div className="t-headline" style={{ textAlign: 'center' }}>{o.title}</div>
          {o.message && <div className="t-footnote nv-alert-msg">{o.message}</div>}
        </div>
        <div className={`nv-alert-btns ${row ? 'is-row' : ''}`}>
          {o.buttons.map((b, i) => (
            <button key={i} className={`nv-alert-btn ${b.style ?? 'default'} ${i === o.buttons.length - 1 ? 'is-pref' : ''}`} onClick={() => pick(b)}>
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ActionView({ o }: { o: Extract<Overlay, { kind: 'action' }> }) {
  const { cls, close } = useCloseAnim(() => remove(o.id));
  useOverlayLayer(o.id, () => close(() => o.resolve(null)));
  return (
    <div className={`nv-ov nv-as-wrap ${cls}`} role="dialog" aria-modal="true" aria-label={o.title ?? 'Azioni'}>
      <div className="nv-scrim" onClick={() => close(() => o.resolve(null))} />
      <div className="nv-as">
        <div className="nv-as-group glass">
          {(o.title || o.message) && (
            <div className="nv-as-head">
              {o.title && <div className="t-footnote nv-as-title">{o.title}</div>}
              {o.message && <div className="t-footnote nv-as-msg">{o.message}</div>}
            </div>
          )}
          {o.actions.map((a, i) => (
            <button
              key={i} disabled={a.disabled}
              className={`nv-as-btn ${a.destructive ? 'is-destructive' : ''}`}
              onClick={() => { haptic('selection'); close(async () => { o.resolve(a.id ?? String(i)); await a.onSelect?.(); }); }}
            >
              {renderIcon(a.icon)}{a.label}
            </button>
          ))}
        </div>
        <button className="nv-as-cancel glass" onClick={() => close(() => o.resolve(null))}>{o.cancelLabel}</button>
      </div>
    </div>
  );
}

function MenuView({ o }: { o: Extract<Overlay, { kind: 'menu' }> }) {
  const { cls, close } = useCloseAnim(() => remove(o.id));
  useOverlayLayer(o.id, () => close(() => o.resolve(null)));
  const menuRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; origin: string } | null>(null);
  const desktop = window.matchMedia('(min-width: 1024px)').matches;
  const W = o.width ?? (desktop && !o.preview ? 228 : 250);
  const vw = window.innerWidth, vh = window.innerHeight;
  const r = o.rect;
  const prevH = Math.min(r.height, vh * 0.4);

  useLayoutEffect(() => {
    const gap = desktop && !o.preview ? 6 : 10;
    const mh = menuRef.current?.offsetHeight ?? o.actions.length * (desktop && !o.preview ? 38 : 44);
    const top = r.top, bottom = Math.min(r.bottom, r.top + prevH);
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom) 0';
    document.body.appendChild(probe);
    const cs = getComputedStyle(probe);
    const minY = (parseFloat(cs.paddingTop) || 0) + 8, maxBottom = vh - (parseFloat(cs.paddingBottom) || 0) - 8;
    probe.remove();
    let y = bottom + gap;
    let vOrigin = 'top';
    if (y + mh > maxBottom) {
      if (top - mh - gap >= minY) { y = top - mh - gap; vOrigin = 'bottom'; }
      else { y = Math.max(minY, maxBottom - mh); vOrigin = 'bottom'; }
    }
    let left: number;
    let hOrigin = 'left';
    if (desktop && !o.preview) {
      if (o.isPoint) {
        left = r.left;
        if (left + W > vw - 12 && r.left - W >= 12) { left = r.left - W; hOrigin = 'right'; }
      } else {
        const alignRight = o.align === 'right' || (!o.align && r.left + r.width / 2 > vw / 2);
        if (alignRight) { left = r.right - W; hOrigin = 'right'; }
        else { left = r.left; hOrigin = 'left'; }
      }
      left = Math.min(Math.max(12, left), vw - W - 12);
    } else {
      left = Math.min(Math.max(12, r.left + (r.width > W ? 12 : 0)), vw - W - 12);
    }
    setPos({ top: y, left, origin: `${vOrigin} ${hOrigin}` });
  }, [o, r, prevH, vh, vw, W, desktop]);

  useEffect(() => {
    if (!o.preview || !prevRef.current) return;
    const clone = o.anchor.cloneNode(true) as HTMLElement;
    clone.removeAttribute('id');
    clone.style.cssText = `width:${r.width}px;margin:0;pointer-events:none;`;
    prevRef.current.appendChild(clone);
    return () => { clone.remove(); };
  }, [o, r.width]);

  return (
    <div className={`nv-ov nv-menu-wrap ${!o.preview ? 'is-dropdown' : ''} ${cls}`} role="dialog" aria-modal="true">
      <div className="nv-scrim is-blur" onClick={() => close(() => o.resolve(null))} />
      {o.preview && (
        <div ref={prevRef} className="nv-menu-preview" style={{ top: r.top, left: r.left, width: r.width, maxHeight: prevH }} />
      )}
      <div
        ref={menuRef}
        className="nv-menu glass"
        style={{ top: pos?.top ?? -999, left: pos?.left ?? 0, width: W, transformOrigin: pos?.origin ?? 'top left', visibility: pos ? 'visible' : 'hidden' }}
        role="menu"
      >
        {o.actions.map((a, i) => (
          <button
            key={i} role="menuitem" disabled={a.disabled}
            className={`nv-menu-item ${a.destructive ? 'is-destructive' : ''}`}
            onClick={() => { haptic('selection'); close(async () => { o.resolve(a.id ?? String(i)); await a.onSelect?.(); }); }}
          >
            <span className="nv-menu-label">{a.label}</span>
            {a.icon && <span className="nv-menu-ico" aria-hidden>{renderIcon(a.icon)}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function OverlayHost() {
  const items = store.use((s) => s.items);
  useEffect(() => {
    const root = document.getElementById('nv-app-root');
    const sheets = document.querySelector('.nv-sheet-host');
    if (items.length) { root?.setAttribute('inert', ''); sheets?.setAttribute('inert', ''); }
    else { sheets?.removeAttribute('inert'); if (!document.documentElement.classList.contains('sheet-open')) root?.removeAttribute('inert'); }
  }, [items.length]);
  return (
    <div className="nv-overlay-host vv-box">
      {items.map((o) =>
        o.kind === 'alert' ? <AlertView key={o.id} o={o} /> : o.kind === 'action' ? <ActionView key={o.id} o={o} /> : <MenuView key={o.id} o={o} />,
      )}
    </div>
  );
}
