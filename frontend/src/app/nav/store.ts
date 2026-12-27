import { createContext, useContext, useMemo, type ComponentType } from 'react';
import { createStore } from '@/native/store';
import { popLayer, pushLayer, replaceUrl } from '@/native/history';
import { presentSheet } from '@/native/sheet/store';
import { matchRoute, TAB_ROOT, TABS, inferTab, type TabId, type RouteDef } from './registry';
import type { ReactElement } from 'react';

export interface Entry {
  key: string;
  path: string; // pathname+search
  def: RouteDef | null;
  params: Record<string, string>;
  search: string;
  props?: Record<string, unknown>;
  /** animate on mount (push) */
  animate: boolean;
}
interface NavState {
  active: TabId;
  visited: TabId[];
  stacks: Record<TabId, Entry[]>;
}

let seq = 1;
const mk = (full: string, props?: Record<string, unknown>, animate = false): Entry => {
  const m = matchRoute(full);
  return {
    key: `e${seq++}`, path: full, def: m?.def ?? null, params: m?.params ?? {}, search: m?.search ?? '',
    props, animate,
  };
};
const empty = (): Record<TabId, Entry[]> => ({ today: [], moves: [], wealth: [], insights: [], more: [] });

export const navStore = createStore<NavState>({ active: 'today', visited: ['today'], stacks: empty() });
/** keys popped by an already-completed swipe: skip the leave animation */
export const silentPops = new Set<string>();
const hasLayerKey = new Set<string>();

const tabOf = (full: string): TabId => matchRoute(full)?.tab ?? inferTab(full);
const isRoot = (full: string, tab: TabId) => full.split('?')[0] === TAB_ROOT[tab];
const top = (tab: TabId) => { const s = navStore.get().stacks[tab]; return s[s.length - 1]; };

/** Build initial stacks from the current URL. Call once after routes are registered. */
export function initNav() {
  const full = location.pathname + location.search;
  const tab = tabOf(full);
  const stacks = empty();
  const root = mk(TAB_ROOT[tab]);
  stacks[tab] = isRoot(full, tab) ? [root] : [root, mk(full)];
  navStore.set({ active: tab, visited: [tab], stacks });
}

function ensureStack(tab: TabId, stacks: Record<TabId, Entry[]>) {
  return stacks[tab].length ? stacks[tab] : [mk(TAB_ROOT[tab])];
}

export function push(full: string, props?: Record<string, unknown>) {
  const tab = tabOf(full);
  const s = navStore.get();
  const cur = ensureStack(tab, s.stacks);
  const t = cur[cur.length - 1];
  if (s.active === tab && t.path === full && cur.length > 0) return;
  if (isRoot(full, tab)) { switchTab(tab); popToRoot(tab); return; }
  const e = mk(full, props, true);
  navStore.set({
    active: tab,
    visited: s.visited.includes(tab) ? s.visited : [...s.visited, tab],
    stacks: { ...s.stacks, [tab]: [...cur, e] },
  });
  hasLayerKey.add(e.key);
  pushLayer(e.key, () => { silentPops.delete(e.key); removeKey(tab, e.key); }, full);
}

function removeKey(tab: TabId, key: string) {
  navStore.set((s) => ({ ...s, stacks: { ...s.stacks, [tab]: s.stacks[tab].filter((e) => e.key !== key) } }));
}

export function pop(opts: { silent?: boolean } = {}) {
  const s = navStore.get();
  const st = s.stacks[s.active];
  if (st.length < 2) return false;
  const e = st[st.length - 1];
  if (opts.silent) silentPops.add(e.key);
  removeKey(s.active, e.key);
  const parent = st[st.length - 2].path;
  if (hasLayerKey.delete(e.key)) popLayer(e.key);
  // history.back() is async: re-assert the URL of the screen we landed on once it settled
  window.setTimeout(() => replaceUrl(currentPath() === parent ? parent : currentPath()), 80);
  return true;
}

export function replace(full: string, props?: Record<string, unknown>) {
  const s = navStore.get();
  const tab = tabOf(full);
  const cur = ensureStack(tab, s.stacks);
  const old = cur[cur.length - 1];
  const e = { ...mk(full, props, false) };
  if (hasLayerKey.delete(old.key)) { hasLayerKey.add(e.key); }
  navStore.set({ ...s, active: tab, visited: s.visited.includes(tab) ? s.visited : [...s.visited, tab], stacks: { ...s.stacks, [tab]: [...cur.slice(0, -1), e] } });
  replaceUrl(full);
}

export function popToRoot(tab: TabId = navStore.get().active) {
  const s = navStore.get();
  const st = s.stacks[tab];
  if (st.length < 2) return;
  for (let i = st.length - 1; i >= 1; i--) if (hasLayerKey.delete(st[i].key)) popLayer(st[i].key);
  navStore.set({ ...s, stacks: { ...s.stacks, [tab]: [st[0]] } });
  if (s.active === tab) replaceUrl(st[0].path);
}

function scrollTopOf(tab: TabId) {
  const scr = document.querySelector<HTMLElement>(`.nv-stack[data-tab="${tab}"] .nv-screen.is-top`);
  if (!scr) return;
  const root = scr.querySelector<HTMLElement>('[data-scroll-root]');
  if (root) { root.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const all = scr.querySelectorAll<HTMLElement>('*');
  for (const el of all) {
    if (el.scrollTop > 0) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === 'auto' || oy === 'scroll') { el.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    }
  }
}

export function switchTab(tab: TabId) {
  const s = navStore.get();
  if (s.active === tab) {
    if (s.stacks[tab].length > 1) popToRoot(tab); else scrollTopOf(tab);
    return;
  }
  const stacks = s.stacks[tab].length ? s.stacks : { ...s.stacks, [tab]: [mk(TAB_ROOT[tab])] };
  navStore.set({ active: tab, visited: s.visited.includes(tab) ? s.visited : [...s.visited, tab], stacks });
  replaceUrl(top(tab).path);
}

/** Direct sidebar navigation: lands cleanly on the target screen without piling up deep back stacks. */
export function goSidebar(full: string) {
  const tab = tabOf(full);
  if (isRoot(full, tab)) {
    switchTab(tab);
    popToRoot(tab);
    return;
  }
  const s = navStore.get();
  const root = s.stacks[tab][0] ?? mk(TAB_ROOT[tab]);
  const old = s.stacks[tab];
  if (old.length > 1 && old[old.length - 1].path === full && s.active === tab) {
    scrollTopOf(tab);
    return;
  }
  for (let i = old.length - 1; i >= 1; i--) if (hasLayerKey.delete(old[i].key)) popLayer(old[i].key);
  const e = mk(full, undefined, false);
  navStore.set({
    active: tab,
    visited: s.visited.includes(tab) ? s.visited : [...s.visited, tab],
    stacks: { ...s.stacks, [tab]: [root, e] },
  });
  replaceUrl(full);
}

export function currentPath() { const s = navStore.get(); return top(s.active)?.path ?? '/'; }

/* ------------------------------------------------------------------ hooks */
export interface Nav {
  /** push a registered path (e.g. '/moves/12?x=1') on its tab's stack; optional props reach the screen component */
  push: (path: string, props?: Record<string, unknown>) => void;
  pop: () => void;
  replace: (path: string, props?: Record<string, unknown>) => void;
  popToRoot: (tab?: TabId) => void;
  switchTab: (tab: TabId) => void;
  /** present a sheet: nav.present(<MySheet/>) */
  present: (el: ReactElement) => string;
}
export const nav: Nav = {
  push, pop: () => { pop(); }, replace, popToRoot, switchTab, present: presentSheet,
};

export function useNav(): Nav & { tab: TabId; canGoBack: boolean; path: string } {
  const tab = navStore.use((s) => s.active);
  const depth = navStore.use((s) => s.stacks[s.active].length);
  const path = navStore.use((s) => s.stacks[s.active][s.stacks[s.active].length - 1]?.path ?? '/');
  return useMemo(() => ({ ...nav, tab, canGoBack: depth > 1, path }), [tab, depth, path]);
}

/* ---------------------------------------------------------- screen context */
export interface ScreenCtxValue { entry: Entry; isTop: boolean; tabActive: boolean; tab: TabId; depth: number }
export const ScreenCtx = createContext<ScreenCtxValue | null>(null);

/** Route info for the current screen. */
export function useRoute() {
  const c = useContext(ScreenCtx);
  if (!c) throw new Error('useRoute outside a screen');
  return useMemo(() => ({
    params: c.entry.params, query: new URLSearchParams(c.entry.search), path: c.entry.path,
    props: c.entry.props ?? {}, isTop: c.isTop, isActive: c.isTop && c.tabActive, depth: c.depth,
  }), [c.entry, c.isTop, c.tabActive, c.depth]);
}
/** true while this screen is the visible one (use to pause polling/refetch). */
export function useScreenActive() {
  const c = useContext(ScreenCtx);
  return !!c && c.isTop && c.tabActive;
}

export type { ComponentType };
export { TABS };
