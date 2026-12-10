import { useEffect, useMemo, useState } from 'react';
import { Sheet, presentSheet, useSheetControls, toast, haptic } from '@/native';
import { Button, EmptyState, Icon, IconTile, Row, SearchField, Section, Skeleton, cx, formatMoney } from '@/ui';
import { api } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import type { Account, Category } from '@/types/api';
import { applyTags, pickableCategories, useAccounts, useCategories, useTags, type Tag } from './data';
import { errMsg, type Move } from './model';

/* ------------------------------------------------------------------ recents */
const recentKey = (t: string) => `moves.recentCats.${t}`;
export function recentCategoryIds(type: string): number[] {
  try { return JSON.parse(localStorage.getItem(recentKey(type)) || '[]'); } catch { return []; }
}
export function rememberCategory(type: string, id: number) {
  const list = [id, ...recentCategoryIds(type).filter((x) => x !== id)].slice(0, 8);
  try { localStorage.setItem(recentKey(type), JSON.stringify(list)); } catch { /* ignore */ }
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ------------------------------------------------------------------ CategoryPickerSheet (grid) */
export interface CategoryPickerProps {
  type: 'income' | 'expense';
  selectedId?: number | null;
  onPick: (c: Category) => void;
  title?: string;
}
export function CategoryPickerSheet({ type, selectedId, onPick, title = 'Categoria' }: CategoryPickerProps) {
  const { dismiss } = useSheetControls();
  const { data, isLoading } = useCategories();
  const [q, setQ] = useState('');
  const list = useMemo(() => pickableCategories(data, type, selectedId), [data, type, selectedId]);
  const recents = useMemo(() => recentCategoryIds(type).map((id) => list.find((c) => c.id === id)).filter(Boolean).slice(0, 4) as Category[], [list, type]);
  const shown = q.trim() ? list.filter((c) => norm(c.name).includes(norm(q))) : list;
  const pick = (c: Category) => { haptic('selection'); onPick(c); dismiss(); };
  const tile = (c: Category) => (
    <button key={c.id} type="button" className={cx('mv-cat pressable', c.id === selectedId && 'is-on')} onClick={() => pick(c)} aria-pressed={c.id === selectedId}>
      <IconTile icon={c.icon || 'Tag'} color={c.color} seed={c.id} size={44} circle />
      <span className="t-caption mv-cat-name">{c.name}</span>
    </button>
  );
  return (
    <Sheet detent="medium" title={title} noScroll leading={<Button variant="plain" size="medium" onClick={dismiss}>Annulla</Button>}>
      <div className="mv-pick-head"><SearchField value={q} onChange={setQ} placeholder="Cerca categoria" /></div>
      <div className="mv-pick-scroll">
        {isLoading ? <div className="mv-cat-grid">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} height={74} radius={14} />)}</div>
          : shown.length === 0 ? <EmptyState icon="Search" title="Nessuna categoria" message={q ? `Nessun risultato per “${q}”.` : 'Crea una categoria da Altro.'} />
          : <>
            {!q && recents.length > 0 && <><h3 className="t-footnote t-label-2 mv-pick-h">Recenti</h3><div className="mv-cat-grid">{recents.map(tile)}</div></>}
            <h3 className="t-footnote t-label-2 mv-pick-h">{q ? 'Risultati' : 'Tutte'}</h3>
            <div className="mv-cat-grid">{shown.map(tile)}</div>
          </>}
      </div>
    </Sheet>
  );
}
export const openCategoryPicker = (p: CategoryPickerProps) => presentSheet(<CategoryPickerSheet {...p} />);

/* ------------------------------------------------------------------ AccountPickerSheet */
export interface AccountPickerProps {
  selectedId?: number | null;
  excludeId?: number | null;
  title?: string;
  onPick: (a: Account) => void;
}
export function AccountPickerSheet({ selectedId, excludeId, title = 'Conto', onPick }: AccountPickerProps) {
  const { dismiss } = useSheetControls();
  const { data, isLoading } = useAccounts();
  const list = (data ?? []).filter((a) => a.id !== excludeId);
  const liq = list.filter((a) => a.kind !== 'investment');
  const inv = list.filter((a) => a.kind === 'investment');
  const row = (a: Account) => (
    <Row key={a.id} leading={<IconTile icon={a.icon || 'Wallet'} color="blue" seed={a.id} />} title={a.name} subtitle={a.currency}
      value={formatMoney(a.balance, { currency: a.currency })} accessory={a.id === selectedId ? 'check' : undefined}
      onClick={() => { haptic('selection'); onPick(a); dismiss(); }} />
  );
  return (
    <Sheet detent="auto" title={title} leading={<Button variant="plain" size="medium" onClick={dismiss}>Annulla</Button>}>
      <div className="mv-pad">
        {isLoading ? <Skeleton height={120} radius={14} /> : list.length === 0 ? <EmptyState icon="Wallet" title="Nessun conto" message="Crea un conto da Altro → Conti." />
          : <>
            <Section>{liq.map(row)}</Section>
            {inv.length > 0 && <Section title="Investimenti">{inv.map(row)}</Section>}
          </>}
      </div>
    </Sheet>
  );
}
export const openAccountPicker = (p: AccountPickerProps) => presentSheet(<AccountPickerSheet {...p} />);

/* ------------------------------------------------------------------ generic multi picker */
export interface PickItem { id: number; label: string; icon?: string | null; color?: string | null; sub?: string }
export function MultiPickSheet({ title, items, selected, onDone, search = true, loading, onCreate, emptyText }: {
  title: string; items: PickItem[]; selected: number[]; onDone: (ids: number[]) => void; search?: boolean; loading?: boolean;
  onCreate?: (name: string) => Promise<PickItem | null>; emptyText?: string;
}) {
  const { dismiss } = useSheetControls();
  const [sel, setSel] = useState<number[]>(selected);
  const [q, setQ] = useState('');
  const [extra, setExtra] = useState<PickItem[]>([]);
  const [busy, setBusy] = useState(false);
  const all = [...items, ...extra.filter((e) => !items.some((i) => i.id === e.id))];
  const shown = q.trim() ? all.filter((i) => norm(i.label).includes(norm(q))) : all;
  const toggle = (id: number) => { haptic('selection'); setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
  const canCreate = !!onCreate && q.trim().length > 0 && !all.some((i) => norm(i.label) === norm(q.trim()));
  const create = async () => {
    if (!onCreate || busy) return;
    setBusy(true);
    try { const it = await onCreate(q.trim()); if (it) { setExtra((e) => [...e, it]); setSel((s) => [...s, it.id]); setQ(''); } } finally { setBusy(false); }
  };
  return (
    <Sheet detent="medium" title={title} noScroll leading={<Button variant="plain" size="medium" onClick={dismiss}>Annulla</Button>}
      trailing={<Button variant="plain" size="medium" onClick={() => { onDone(sel); dismiss(); }}>Fine{sel.length ? ` (${sel.length})` : ''}</Button>}>
      {search && <div className="mv-pick-head"><SearchField value={q} onChange={setQ} placeholder={onCreate ? 'Cerca o crea' : 'Cerca'} onSubmit={() => canCreate && create()} /></div>}
      <div className="mv-pick-scroll">
        {loading ? <div className="mv-pad"><Skeleton height={140} radius={14} /></div> : (
          <div className="mv-pad">
            {canCreate && <Section><Row leading={<IconTile icon={<Icon name="Plus" size={16} strokeWidth={2.5} />} color="green" />} title={`Crea “${q.trim()}”`} onClick={create} disabled={busy} /></Section>}
            {shown.length === 0 && !canCreate ? <EmptyState icon="Tag" title={emptyText ?? 'Nessun elemento'} /> : shown.length > 0 && (
              <Section>{shown.map((i) => (
                <Row key={i.id} leading={i.icon !== undefined ? <IconTile icon={i.icon || 'Tag'} color={i.color} seed={i.id} /> : undefined} title={i.label} subtitle={i.sub}
                  accessory={sel.includes(i.id) ? 'check' : undefined} selected={sel.includes(i.id)} onClick={() => toggle(i.id)} />
              ))}</Section>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ TagPickerSheet */
export function TagPickerSheet({ selected, onDone }: { selected: number[]; onDone: (ids: number[]) => void }) {
  const { data, isLoading } = useTags();
  const qc = useQueryClient();
  const create = async (name: string): Promise<PickItem | null> => {
    try {
      const r = await api.ai.createTag(name);
      const t: Tag = r.data.tag ?? r.data;
      qc.setQueryData<Tag[]>(['tags'], (old) => [...(old ?? []), t]);
      return { id: t.id, label: t.name };
    } catch (e) { toast.error(errMsg(e, 'Serve connessione per creare un tag')); return null; }
  };
  return <MultiPickSheet title="Tag" items={(data ?? []).map((t) => ({ id: t.id, label: t.name }))} selected={selected} onDone={onDone} loading={isLoading} onCreate={create} emptyText="Nessun tag" />;
}
export const openTagPicker = (selected: number[], onDone: (ids: number[]) => void) => presentSheet(<TagPickerSheet selected={selected} onDone={onDone} />);

/* ------------------------------------------------------------------ BulkTagSheet */
type TriState = 'on' | 'off' | 'mixed';
export function BulkTagSheet({ moves, onApplied }: { moves: Move[]; onApplied?: () => void }) {
  const { dismiss } = useSheetControls();
  const { data, isLoading } = useTags();
  const tags = data ?? [];
  const initial = useMemo(() => {
    const m = new Map<number, TriState>();
    for (const t of tags) {
      const n = moves.filter((x) => x.tags.includes(t.name)).length;
      m.set(t.id, n === 0 ? 'off' : n === moves.length ? 'on' : 'mixed');
    }
    return m;
  }, [tags, moves]);
  const [state, setState] = useState<Map<number, TriState>>(new Map());
  const [busy, setBusy] = useState(false);
  const get = (id: number) => state.get(id) ?? initial.get(id) ?? 'off';
  const cycle = (id: number) => { haptic('selection'); setState((s) => new Map(s).set(id, get(id) === 'on' ? 'off' : 'on')); };
  const add = tags.filter((t) => get(t.id) === 'on' && initial.get(t.id) !== 'on').map((t) => t.id);
  const remove = tags.filter((t) => get(t.id) === 'off' && initial.get(t.id) !== 'off').map((t) => t.id);
  const apply = async () => {
    setBusy(true);
    try {
      await applyTags(moves.filter((m) => !m.pending).map((m) => m.id), add, remove);
      toast.success('Tag aggiornati'); onApplied?.(); dismiss();
    } catch (e) { toast.error(errMsg(e, 'Serve connessione per modificare i tag')); } finally { setBusy(false); }
  };
  return (
    <Sheet detent="medium" title={`Tag · ${moves.length} movimenti`} leading={<Button variant="plain" size="medium" onClick={dismiss}>Annulla</Button>}
      footer={<Button fullWidth loading={busy} disabled={!add.length && !remove.length} onClick={apply}>Applica</Button>}>
      <div className="mv-pad">
        {isLoading ? <Skeleton height={140} radius={14} /> : tags.length === 0 ? <EmptyState icon="Tag" title="Nessun tag" message="Crea tag da Altro → Tag." /> : (
          <Section footer="Tocca per aggiungere o togliere un tag a tutti i movimenti selezionati.">{tags.map((t) => {
            const s = get(t.id);
            return <Row key={t.id} title={t.name} onClick={() => cycle(t.id)}
              accessory={s === 'on' ? 'check' : s === 'mixed' ? <Icon name="Minus" size={20} strokeWidth={2.5} className="ui-row-check" /> : undefined} />;
          })}</Section>
        )}
      </div>
    </Sheet>
  );
}
export const openBulkTags = (moves: Move[], onApplied?: () => void) => presentSheet(<BulkTagSheet moves={moves} onApplied={onApplied} />);

/* ------------------------------------------------------------------ CurrencyPickerSheet */
const COMMON = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CAD', 'AUD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK'];
export function CurrencyPickerSheet({ selected, onPick }: { selected: string; onPick: (c: string) => void }) {
  const { dismiss } = useSheetControls();
  const [list, setList] = useState<string[]>(COMMON);
  useEffect(() => { api.currencies.getAll().then((r) => { const l = (r.data.currencies ?? []).map((c: any) => (typeof c === 'string' ? c : c.code)).filter(Boolean); if (l.length) setList(l); }).catch(() => undefined); }, []);
  const [q, setQ] = useState('');
  const shown = list.filter((c) => c.toLowerCase().includes(q.trim().toLowerCase()));
  const name = (c: string) => { try { return new Intl.DisplayNames('it', { type: 'currency' }).of(c) ?? ''; } catch { return ''; } };
  return (
    <Sheet detent="medium" title="Valuta" noScroll leading={<Button variant="plain" size="medium" onClick={dismiss}>Annulla</Button>}>
      <div className="mv-pick-head"><SearchField value={q} onChange={setQ} placeholder="Cerca valuta" /></div>
      <div className="mv-pick-scroll"><div className="mv-pad"><Section>{shown.map((c) => (
        <Row key={c} title={c} subtitle={name(c)} accessory={c === selected ? 'check' : undefined} onClick={() => { haptic('selection'); onPick(c); dismiss(); }} />
      ))}</Section></div></div>
    </Sheet>
  );
}
export const openCurrencyPicker = (selected: string, onPick: (c: string) => void) => presentSheet(<CurrencyPickerSheet selected={selected} onPick={onPick} />);

