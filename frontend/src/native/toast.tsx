import { createStore } from './store';
import { haptic } from './haptics';

export type ToastKind = 'info' | 'success' | 'error' | 'offline';
export interface ToastItem {
  id: number; message: string; kind: ToastKind; duration: number;
  undoLabel?: string; onUndo?: () => unknown;
}
export const toastStore = createStore<{ items: ToastItem[] }>({ items: [] });

let seq = 1;
const timers = new Map<number, number>();

export function dismissToast(id: number) {
  window.clearTimeout(timers.get(id));
  timers.delete(id);
  toastStore.set((s) => ({ items: s.items.filter((t) => t.id !== id) }));
}

interface ToastOpts { kind?: ToastKind; duration?: number; description?: string }
function show(message: string, opts: ToastOpts & Partial<ToastItem> = {}) {
  const id = seq++;
  const item: ToastItem = {
    id, message, kind: opts.kind ?? 'info', duration: opts.duration ?? (opts.onUndo ? 5000 : 2800),
    undoLabel: opts.undoLabel, onUndo: opts.onUndo,
  };
  toastStore.set((s) => ({ items: [...s.items.slice(-2), item] }));
  if (item.kind === 'error') haptic('error'); else if (item.kind === 'success') haptic('success');
  timers.set(id, window.setTimeout(() => dismissToast(id), item.duration));
  return id;
}

/** toast('Salvato'), toast.success(..), toast.error(..), toastUndo(..). Sonner-compatible surface. */
export const toast = Object.assign(
  (message: string, opts?: ToastOpts) => show(message, opts),
  {
    success: (m: string, o?: ToastOpts) => show(m, { ...o, kind: 'success' }),
    error: (m: string, o?: ToastOpts) => show(m, { ...o, kind: 'error' }),
    info: (m: string, o?: ToastOpts) => show(m, { ...o, kind: 'info' }),
    dismiss: (id?: number) => (id ? dismissToast(id) : toastStore.set({ items: [] })),
  },
);

/** Toast with an "Annulla" action (e.g. after delete). */
export function toastUndo(message: string, onUndo: () => unknown, opts: { label?: string; duration?: number } = {}) {
  return show(message, { onUndo, undoLabel: opts.label ?? 'Annulla', duration: opts.duration ?? 5000 });
}
