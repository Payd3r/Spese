import { createContext, useContext, type ReactElement } from 'react';
import { createStore } from '../store';

export interface SheetEntry { id: string; element: ReactElement }
export interface SheetApi {
  /** user-initiated dismiss (runs onDismissAttempt). Resolves true if closed. */
  attempt: () => Promise<boolean>;
  /** programmatic dismiss, never guarded. */
  close: () => void;
}

export const sheetStore = createStore<{ sheets: SheetEntry[] }>({ sheets: [] });
export const sheetApis = new Map<string, SheetApi>();

let seq = 1;

export function presentSheet(element: ReactElement): string {
  const id = `sheet-${seq++}`;
  sheetStore.set((s) => ({ sheets: [...s.sheets, { id, element }] }));
  return id;
}
export function dismissSheet(id?: string) {
  const sheets = sheetStore.get().sheets;
  const target = id ?? sheets[sheets.length - 1]?.id;
  if (!target) return;
  const api = sheetApis.get(target);
  if (api) api.close(); else removeSheet(target);
}
export function dismissAllSheets() {
  [...sheetStore.get().sheets].reverse().forEach((s) => dismissSheet(s.id));
}
export function removeSheet(id: string) {
  sheetApis.delete(id);
  sheetStore.set((s) => ({ sheets: s.sheets.filter((x) => x.id !== id) }));
}

export interface SheetCtxValue { id: string; index: number; covered: boolean; isTop: boolean }
export const SheetCtx = createContext<SheetCtxValue | null>(null);

/** Inside a presented sheet: its id and controls. */
export function useSheetControls() {
  const ctx = useContext(SheetCtx);
  return {
    id: ctx?.id ?? null,
    /** close this sheet (no guard) */
    dismiss: () => dismissSheet(ctx?.id),
    /** close this sheet honoring onDismissAttempt */
    requestDismiss: () => (ctx ? sheetApis.get(ctx.id)?.attempt() ?? Promise.resolve(false) : Promise.resolve(false)),
  };
}

/** present(<Sheet/>) from anywhere inside the app. */
export function useSheet() {
  const ctx = useContext(SheetCtx);
  return {
    present: presentSheet,
    /** dismiss(id?) — default: the sheet you are in, else the top one */
    dismiss: (id?: string) => dismissSheet(id ?? ctx?.id),
    dismissAll: dismissAllSheets,
  };
}
