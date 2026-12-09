import type { ComponentType } from 'react';

export type TabId = 'today' | 'moves' | 'wealth' | 'insights' | 'more';
export const TABS: TabId[] = ['today', 'moves', 'wealth', 'insights', 'more'];
export const TAB_ROOT: Record<TabId, string> = {
  today: '/', moves: '/moves', wealth: '/wealth', insights: '/insights', more: '/more',
};

export interface RouteProps {
  params: Record<string, string>;
  query: URLSearchParams;
  /** arbitrary props passed with nav.push(path, props) */
  [k: string]: unknown;
}
export interface RouteDef {
  /** '/moves/:id' style pattern */
  path: string;
  component: ComponentType<any>;
  /** owning tab (default inferred from the first path segment, unknown -> 'more') */
  tab?: TabId;
}

const defs: RouteDef[] = [];
const compiled = new Map<RouteDef, { re: RegExp; keys: string[]; score: number }>();

export function inferTab(path: string): TabId {
  const seg = path.split('?')[0].split('/')[1] ?? '';
  if (seg === '') return 'today';
  return (TABS as string[]).includes(seg) ? (seg as TabId) : 'more';
}

/** Register a screen. Call at module load from `features/<x>/routes.ts`. */
export function registerRoute(def: RouteDef | RouteDef[]) {
  (Array.isArray(def) ? def : [def]).forEach((d) => {
    const i = defs.findIndex((x) => x.path === d.path);
    if (i >= 0) defs.splice(i, 1);
    defs.push(d);
    const keys: string[] = [];
    const src = d.path.replace(/\/+$/, '').split('/').map((p) => {
      if (p.startsWith(':')) { keys.push(p.slice(1)); return '([^/]+)'; }
      if (p === '*') { keys.push('*'); return '(.*)'; }
      return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('/');
    compiled.set(d, { re: new RegExp(`^${src || ''}/?$`), keys, score: d.path.split('/').filter((p) => p && !p.startsWith(':') && p !== '*').length * 10 - keys.length });
  });
}

export interface Match { def: RouteDef; params: Record<string, string>; tab: TabId; path: string; search: string }

export function matchRoute(full: string): Match | null {
  const [path, search = ''] = full.split('?');
  const norm = path === '' ? '/' : path;
  const list = [...defs].sort((a, b) => compiled.get(b)!.score - compiled.get(a)!.score);
  for (const d of list) {
    const c = compiled.get(d)!;
    const m = (norm === '/' ? '' : norm).match(c.re) ?? (norm === '/' && d.path === '/' ? ['', ] : null);
    if (m) {
      const params: Record<string, string> = {};
      c.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1] ?? ''); });
      return { def: d, params, tab: d.tab ?? inferTab(norm), path: norm, search: search ? `?${search}` : '' };
    }
  }
  return null;
}

export function hasRoutes() { return defs.length > 0; }
