import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Page, NavBar, Skeleton, SkeletonRows, InlineError, Button, Icon, IconTile, type IconName } from '@/ui';
import { nav, useIsDesktop, useScreenActive, SyncIndicator } from '@/app';

/** Standard pushed screen: large title + back to the previous screen. */
export function SubPage({ title, subtitle, children, onRefresh, trailing, backLabel = 'Altro', hideBackOnDesktop = false }: {
  title: string; subtitle?: ReactNode; children: ReactNode; onRefresh?: () => Promise<unknown> | void; trailing?: ReactNode; backLabel?: string; hideBackOnDesktop?: boolean;
}) {
  const isDesktop = useIsDesktop();
  const resolvedBackLabel = isDesktop && backLabel === 'Altro' ? 'Impostazioni' : backLabel;
  const back = isDesktop && hideBackOnDesktop ? undefined : { label: resolvedBackLabel, onClick: () => nav.pop() };
  return (
    <Page className="st-subpage" onRefresh={onRefresh}>
      <NavBar title={title} subtitle={subtitle} back={back} trailing={trailing ?? <SyncIndicator />} />
      {children}
    </Page>
  );
}

export function Tile({ icon, color }: { icon: IconName; color: string }) {
  return <IconTile icon={<Icon name={icon} size={17} strokeWidth={2} />} color={`var(--c-${color})`} />;
}

/** Tiny fetch hook: loading / error / data / reload, optional polling while the screen is visible. */
export function useLoad<T>(fn: () => Promise<T>, opts: { poll?: (d: T | null) => number | false } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn); fnRef.current = fn;
  const pollRef = useRef(opts.poll); pollRef.current = opts.poll;
  const active = useScreenActive();
  const reload = useCallback(async () => {
    try { const d = await fnRef.current(); setData(d); setError(null); return d; }
    catch (e) { setError((e as { response?: { data?: { error?: string } }; message?: string })?.response?.data?.error || (e as Error)?.message || 'Errore di caricamento'); return null; }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (active) void reload(); }, [active, reload]);
  useEffect(() => {
    if (!active) return;
    const ms = pollRef.current?.(data);
    if (!ms) return;
    const t = window.setTimeout(() => { void reload(); }, ms);
    return () => window.clearTimeout(t);
  }, [data, active, reload]);
  return { data, error, loading, reload, setData };
}

export function LoadState({ loading, error, onRetry, rows = 3 }: { loading: boolean; error: string | null; onRetry: () => void; rows?: number }) {
  if (loading) return <div className="st-pad" aria-busy="true"><Skeleton width={90} height={12} style={{ margin: '0 16px 8px' }} /><SkeletonRows count={rows} /></div>;
  if (error) return <div className="st-pad"><InlineError>{error}</InlineError><Button variant="tinted" size="medium" onClick={onRetry}>Riprova</Button></div>;
  return null;
}
