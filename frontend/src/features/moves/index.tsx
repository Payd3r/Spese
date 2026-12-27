import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SyncIndicator, setTabBadge, useIsDesktop, useNav, useRoute } from '@/app';
import { haptic, confirmDestructive } from '@/native';
import { Banner, Button, Chip, EmptyState, Icon, IconButton, NavBar, Page, SearchField, Skeleton, SkeletonRows, Spinner, formatDayRelative, formatMoney, useScrollRoot, cx } from '@/ui';
import { isCountedTransaction } from '@/lib/cacheManager';
import { changeCategory, duplicateMove, editMove, moveActions, openMove, removeMoves, tagMoves } from './actions';
import { hiddenStore, useMovesList, useReviewCount, useTags } from './data';
import { openFilters } from './FiltersSheet';
import { EMPTY_FILTERS, PRESET_LABEL, SORT_LABEL, countActive, isSortedByDate, resetFilters, setFilters, useFilters } from './filters';
import { type Move, localDay, signed } from './model';
import { MoveRow, type SwipeAction } from './rows';
import { openTransaction } from './TransactionSheet';
import './moves.css';

function useDebounced<T>(v: T, ms: number) {
  const [x, setX] = useState(v);
  useEffect(() => { const t = window.setTimeout(() => setX(v), ms); return () => window.clearTimeout(t); }, [v, ms]);
  return x;
}

function Sentinel({ onVisible, disabled }: { onVisible: () => void; disabled: boolean }) {
  const root = useScrollRoot();
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onVisible);
  cb.current = onVisible;
  useEffect(() => {
    const el = ref.current;
    if (!el || !root || disabled) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) cb.current(); }, { root, rootMargin: '0px 0px 700px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [root, disabled]);
  return <div ref={ref} className="mv-sentinel" aria-hidden />;
}

interface Group { day: string; items: Move[]; total: number }
function groupByDay(items: Move[]): Group[] {
  const out: Group[] = [];
  for (const m of items) {
    const day = localDay(m.transactionDate);
    let g = out[out.length - 1];
    if (!g || g.day !== day) { g = { day, items: [], total: 0 }; out.push(g); }
    g.items.push(m);
    if (isCountedTransaction(m)) g.total += signed(m);
  }
  return out;
}

export default function Moves() {
  const nav = useNav();
  const isDesktop = useIsDesktop();
  const { props: routeProps, query } = useRoute();
  const filters = useFilters();
  // initial filters from other features: nav.push('/moves?categoryId=&startDate=&endDate=&type=', { filters })
  const incoming = useMemo(() => {
    const f = (routeProps.filters ?? {}) as Record<string, unknown>;
    const g = (k: string) => (f[k] ?? query.get(k) ?? '') as string | number;
    const cat = Number(g('categoryId')), start = String(g('startDate') || ''), end = String(g('endDate') || ''), type = String(g('type') || '');
    if (!cat && !start && !end && !type) return null;
    return { cat, start, end, type };
  }, [routeProps.filters, query]);
  const incomingKey = incoming ? JSON.stringify(incoming) : '';
  useEffect(() => {
    if (!incoming) return;
    setFilters({
      ...EMPTY_FILTERS,
      categoryIds: incoming.cat ? [incoming.cat] : [],
      ...(incoming.start || incoming.end ? { datePreset: 'custom' as const, startDate: incoming.start, endDate: incoming.end } : {}),
      kind: incoming.type === 'expense' || incoming.type === 'income' ? incoming.type : 'all',
    });
    setSearchInput('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingKey]);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput, 250);
  const { data: tags = [] } = useTags();
  const tagNames = useMemo(() => filters.tagIds.map((id) => tags.find((t) => t.id === id)?.name).filter(Boolean) as string[], [filters.tagIds, tags]);
  const list = useMovesList(filters, search, tagNames);
  const hidden = hiddenStore.use((s) => s.keys);
  const reviewCount = useReviewCount();
  useEffect(() => { setTabBadge('moves', reviewCount || null); }, [reviewCount]);

  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const items = useMemo(() => list.items.filter((m) => !hidden.includes(m.key)), [list.items, hidden]);
  const dated = isSortedByDate(filters);
  const groups = useMemo(() => (dated ? groupByDay(filters.sortBy === 'date_asc' ? items : items) : []), [items, dated, filters.sortBy]);

  const startSelect = useCallback((m?: Move) => { setSelecting(true); setSel(new Set(m ? [m.key] : [])); if (m) haptic('selection'); }, []);
  const stopSelect = useCallback(() => { setSelecting(false); setSel(new Set()); }, []);
  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.documentElement.classList.contains('sheet-open') || document.querySelector('.nv-overlay-host .nv-ov')) return;
      e.preventDefault();
      stopSelect();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selecting, stopSelect]);
  const toggle = useCallback((m: Move) => { haptic('selection'); setSel((s) => { const n = new Set(s); if (n.has(m.key)) n.delete(m.key); else n.add(m.key); return n; }); }, []);
  const chosen = useMemo(() => items.filter((m) => sel.has(m.key)), [items, sel]);
  const allSelected = items.length > 0 && chosen.length === items.length;

  const menu = useCallback((m: Move) => moveActions(m, { onSelect: () => startSelect(m) }), [startSelect]);
  const swipe = useCallback((m: Move): { leading: SwipeAction[]; trailing: SwipeAction[] } => {
    const del: SwipeAction = { id: 'del', label: 'Elimina', icon: 'Trash2', tone: 'danger', run: () => removeMoves([m]) };
    if (m.pending) return { leading: [], trailing: [del] };
    return {
      leading: [
        { id: 'dup', label: 'Duplica', icon: 'Copy', tone: 'accent', run: () => duplicateMove(m) },
        { id: 'tag', label: 'Tag', icon: 'Hash', tone: 'gray', run: () => tagMoves([m]) },
      ],
      trailing: [{ id: 'edit', label: 'Modifica', icon: 'Pencil', tone: 'gray', run: () => editMove(m) }, del],
    };
  }, []);

  const bulkDelete = async () => {
    if (!chosen.length) return;
    if (!(await confirmDestructive({ title: `Eliminare ${chosen.length} movimenti?`, message: 'Potrai annullare per alcuni secondi.', label: 'Elimina' }))) return;
    removeMoves(chosen); stopSelect();
  };

  // quick chips
  const monthOn = filters.datePreset === 'this_month';
  const noQuick = filters.kind === 'all' && !filters.review && !monthOn;
  const quick = (p: Partial<typeof filters>) => { haptic('selection'); setFilters(p); };

  // removable chips for the advanced filters
  const active: { id: string; label: string; clear: () => void }[] = [];
  if (filters.datePreset !== 'all' && !monthOn) active.push({ id: 'date', label: filters.datePreset === 'custom' ? `${filters.startDate || '…'} → ${filters.endDate || 'oggi'}` : PRESET_LABEL[filters.datePreset], clear: () => setFilters({ datePreset: 'all', startDate: '', endDate: '' }) });
  if (filters.accountIds.length) active.push({ id: 'acc', label: `${filters.accountIds.length} ${filters.accountIds.length === 1 ? 'conto' : 'conti'}`, clear: () => setFilters({ accountIds: [] }) });
  if (filters.categoryIds.length) active.push({ id: 'cat', label: `${filters.categoryIds.length} ${filters.categoryIds.length === 1 ? 'categoria' : 'categorie'}`, clear: () => setFilters({ categoryIds: [] }) });
  if (filters.tagIds.length) active.push({ id: 'tag', label: tagNames.length ? tagNames.join(', ') : `${filters.tagIds.length} tag`, clear: () => setFilters({ tagIds: [] }) });
  if (filters.minAmount != null || filters.maxAmount != null) active.push({ id: 'amt', label: `${filters.minAmount != null ? formatMoney(filters.minAmount, { trim: true }) : '0'} – ${filters.maxAmount != null ? formatMoney(filters.maxAmount, { trim: true }) : '∞'}`, clear: () => setFilters({ minAmount: null, maxAmount: null }) });
  if (filters.offline) active.push({ id: 'off', label: 'In attesa di sync', clear: () => setFilters({ offline: false }) });
  if (filters.sortBy !== 'date_desc') active.push({ id: 'sort', label: SORT_LABEL[filters.sortBy], clear: () => setFilters({ sortBy: 'date_desc' }) });
  const advanced = countActive({ ...filters, kind: 'all', review: false, datePreset: monthOn ? 'all' : filters.datePreset });

  const refresh = async () => { await list.reload(); };
  const filtered = !noQuick || active.length > 0 || !!search;

  const trailing = selecting ? (
    <Button variant="plain" size="medium" onClick={() => setSel(allSelected ? new Set() : new Set(items.map((m) => m.key)))}>{allSelected ? 'Deseleziona' : 'Seleziona tutto'}</Button>
  ) : (
    <>
      <SyncIndicator />
      <IconButton icon="SlidersHorizontal" label={advanced ? `Filtri, ${advanced} attivi` : 'Filtri'} variant="plain" badge={advanced || undefined} onClick={openFilters} />
      <IconButton icon="CheckCircle2" label="Seleziona" variant="plain" onClick={() => startSelect()} />
    </>
  );

  return (
    <>
      <Page onRefresh={refresh} padBottom={selecting ? 84 : 0} className="mv-page">
        <NavBar title={selecting ? (chosen.length ? (chosen.length === 1 ? "1 selezionato" : `${chosen.length} selezionati`) : 'Seleziona') : 'Movimenti'} large
          leading={selecting ? <Button variant="plain" size="medium" onClick={stopSelect}>Fine</Button> : undefined}
          trailing={trailing}
          search={!isDesktop && !selecting ? <SearchField value={searchInput} onChange={setSearchInput} placeholder="Cerca movimenti" /> : undefined} />

        <div className="mv-toolbar">
          <div className="mv-chips" role="toolbar" aria-label="Filtri rapidi">
            <Chip selected={noQuick} onClick={() => quick({ kind: 'all', review: false, ...(monthOn ? { datePreset: 'all' as const } : {}) })}>Tutti</Chip>
            <Chip selected={filters.kind === 'expense'} onClick={() => quick({ kind: filters.kind === 'expense' ? 'all' : 'expense' })}>Spese</Chip>
            <Chip selected={filters.kind === 'income'} onClick={() => quick({ kind: filters.kind === 'income' ? 'all' : 'income' })}>Entrate</Chip>
            <Chip selected={filters.kind === 'transfer'} onClick={() => quick({ kind: filters.kind === 'transfer' ? 'all' : 'transfer' })}>Giroconti</Chip>
            <Chip selected={filters.review} leading={reviewCount ? <span className="mv-chip-dot" aria-hidden /> : undefined} onClick={() => quick({ review: !filters.review })}>Da rivedere{reviewCount ? ` · ${reviewCount}` : ''}</Chip>
            <Chip selected={monthOn} onClick={() => quick({ datePreset: monthOn ? 'all' : 'this_month', startDate: '', endDate: '' })}>Questo mese</Chip>
          </div>
          {isDesktop && !selecting && (
            <div className="mv-toolbar-search">
              <SearchField value={searchInput} onChange={setSearchInput} placeholder="Cerca movimenti" />
            </div>
          )}
        </div>
        {active.length > 0 && (
          <div className="mv-chips is-active" aria-label="Filtri attivi">
            {active.map((a) => <Chip key={a.id} selected onRemove={a.clear} onClick={openFilters}>{a.label}</Chip>)}
            <Button variant="plain" size="small" onClick={resetFilters}>Rimuovi tutti</Button>
          </div>
        )}
        {reviewCount > 0 && !filters.review && !selecting && (
          <button type="button" className="mv-review-card pressable" onClick={() => nav.push('/moves/review')}>
            <Icon name="Sparkles" size={20} /><span className="t-subhead">{reviewCount} {reviewCount === 1 ? 'movimento' : 'movimenti'} da rivedere</span><Icon name="ChevronRight" size={18} strokeWidth={2.5} className="t-label-3" />
          </button>
        )}
        {list.offline && <div className="mv-banner"><Banner tone="info" icon="WifiOff" title="Sei offline" /></div>}

        {list.loading && items.length === 0 ? (
          <div className="mv-groups" aria-busy="true" aria-label="Caricamento">
            {[5, 4].map((n, i) => (
              <section key={i} className="mv-day">
                <div className="mv-day-skel"><Skeleton width={70} height={11} /><Skeleton width={52} height={11} /></div>
                <div className="mv-day-list"><SkeletonRows count={n} /></div>
              </section>
            ))}
          </div>
        ) : list.error && items.length === 0 ? (
          <EmptyState icon="AlertCircle" title="Non riesco a caricare" message={list.error} action={<Button variant="tinted" size="medium" onClick={() => list.reload()}>Riprova</Button>} />
        ) : items.length === 0 ? (
          <EmptyState icon={filtered ? 'Search' : 'Receipt'} title={filtered ? 'Nessun risultato' : 'Nessun movimento'}
            message={filtered ? 'Cambia ricerca o filtri.' : undefined}
            action={filtered ? <Button variant="tinted" size="medium" onClick={() => { resetFilters(); setSearchInput(''); }}>Azzera filtri</Button> : <Button size="medium" onClick={() => openTransaction({})}>Nuovo movimento</Button>} />
        ) : dated ? (
          <div role="list" aria-label="Movimenti" className="mv-groups">
            {groups.map((g) => (
              <section key={g.day} className="mv-day">
                <header className="mv-day-head t-caption">
                  <span className="mv-day-name">{formatDayRelative(g.day + 'T12:00:00')}</span>
                  {g.total !== 0 && <span className={cx('mv-day-total tabular', g.total > 0 && 't-positive')}>{formatMoney(g.total, { sign: 'auto' })}</span>}
                </header>
                <div className="mv-day-list">
                  {g.items.map((m) => <MoveRow key={m.key} m={m} selecting={selecting} selected={sel.has(m.key)} onOpen={openMove} onToggle={toggle} menu={menu} swipe={swipe} />)}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div role="list" aria-label="Movimenti" className="mv-day-list mv-flat">
            {items.map((m) => <MoveRow key={m.key} m={m} selecting={selecting} selected={sel.has(m.key)} onOpen={openMove} onToggle={toggle} menu={menu} swipe={swipe} />)}
          </div>
        )}
        {items.length > 0 && <Sentinel onVisible={list.loadMore} disabled={!list.hasMore || list.loadingMore} />}
        {list.loadingMore && <div className="mv-more"><Spinner size={20} label="Carico altri movimenti" /></div>}
      </Page>

      <div className={cx('mv-bulk glass', selecting && 'is-on')} {...(!selecting ? ({ inert: '' } as object) : {})} role="toolbar" aria-label="Azioni sui selezionati">
        <button type="button" className="mv-bulk-btn pressable" disabled={!chosen.length} onClick={() => tagMoves(chosen, stopSelect)}><Icon name="Hash" size={22} /><span className="t-caption">Tag</span></button>
        <button type="button" className="mv-bulk-btn pressable" disabled={!chosen.length} onClick={() => changeCategory(chosen, stopSelect)}><Icon name="Tag" size={22} /><span className="t-caption">Categoria</span></button>
        <button type="button" className="mv-bulk-btn pressable is-danger" disabled={!chosen.length} onClick={bulkDelete}><Icon name="Trash2" size={22} /><span className="t-caption">Elimina</span></button>
      </div>
    </>
  );
}
