import { useState } from 'react';
import { Sheet, presentSheet, useSheetControls, blurActive } from '@/native';
import { Button, Chip, DateField, IconTile, Row, Section, SelectRow, Segmented, Switch, TextField, parseAmount } from '@/ui';
import type { DatePreset, SortOption } from '@/lib/transactionFilters';
import { useAccounts, useCategories, useTags } from './data';
import { EMPTY_FILTERS, PRESET_LABEL, SORT_LABEL, setFilters, useFilters, type Kind, type MoveFilters } from './filters';
import { MultiPickSheet } from './pickers';

const PRESETS: DatePreset[] = ['all', 'this_month', 'last_month', 'last_week', 'yesterday', 'this_year', 'custom'];
const amt = (n: number | null) => (n == null ? '' : String(n).replace('.', ','));
const summary = (names: string[]) => (names.length === 0 ? undefined : names.length <= 2 ? names.join(', ') : `${names.length} selezionati`);

export function FiltersSheet() {
  const { dismiss } = useSheetControls();
  const current = useFilters();
  const [d, setD] = useState<MoveFilters>(current);
  const [min, setMin] = useState(amt(current.minAmount));
  const [max, setMax] = useState(amt(current.maxAmount));
  const { data: accounts = [] } = useAccounts();
  const { data: cats = [] } = useCategories();
  const { data: tags = [] } = useTags();
  const patch = (p: Partial<MoveFilters>) => setD((s) => ({ ...s, ...p }));

  const names = (ids: number[], list: { id: number; name: string }[]) => ids.map((i) => list.find((x) => x.id === i)?.name).filter(Boolean) as string[];
  const pick = (title: string, items: Parameters<typeof MultiPickSheet>[0]['items'], selected: number[], on: (ids: number[]) => void, search = true) => {
    blurActive();
    presentSheet(<MultiPickSheet title={title} items={items} selected={selected} onDone={on} search={search} />);
  };
  const apply = () => {
    const mn = parseAmount(min), mx = parseAmount(max);
    setFilters({ ...d, minAmount: Number.isFinite(mn) ? mn : null, maxAmount: Number.isFinite(mx) ? mx : null });
    dismiss();
  };
  const reset = () => { setD({ ...EMPTY_FILTERS }); setMin(''); setMax(''); };
  const visibleCats = cats.filter((c) => c.name !== 'Trasferimento');

  return (
    <Sheet detent="large" title="Filtri" leading={<Button variant="plain" size="medium" onClick={dismiss}>Annulla</Button>}
      trailing={<Button variant="plain" size="medium" onClick={reset}>Azzera</Button>}
      footer={<Button fullWidth onClick={apply}>Applica</Button>}>
      <div className="mv-pad mv-filters">
        <Section title="Periodo" list={false}>
          <div className="mv-chiprow">{PRESETS.map((p) => <Chip key={p} selected={d.datePreset === p} onClick={() => patch({ datePreset: p })}>{PRESET_LABEL[p]}</Chip>)}</div>
          {d.datePreset === 'custom' && (
            <div className="ui-list mv-mt">
              <DateField label="Dal" value={d.startDate} onChange={(v) => patch({ startDate: v })} max={d.endDate || undefined} />
              <DateField label="Al" value={d.endDate} onChange={(v) => patch({ endDate: v })} min={d.startDate || undefined} />
            </div>
          )}
        </Section>
        <Section title="Tipo" list={false}>
          <Segmented aria-label="Tipo" value={d.kind} onChange={(v) => patch({ kind: v as Kind })}
            options={[{ value: 'all', label: 'Tutti' }, { value: 'expense', label: 'Spese' }, { value: 'income', label: 'Entrate' }, { value: 'transfer', label: 'Giroconti' }]} />
        </Section>
        <Section>
          <SelectRow label="Conti" leading={<IconTile icon="Wallet" color="blue" />} value={summary(names(d.accountIds, accounts))} placeholder="Tutti"
            onPress={() => pick('Conti', accounts.map((a) => ({ id: a.id, label: a.name, sub: a.currency, icon: a.icon || 'Wallet', color: 'blue' })), d.accountIds, (ids) => patch({ accountIds: ids }), false)} />
          <SelectRow label="Categorie" leading={<IconTile icon="Tag" color="orange" />} value={summary(names(d.categoryIds, cats))} placeholder="Tutte"
            onPress={() => pick('Categorie', visibleCats.map((c) => ({ id: c.id, label: c.name, sub: c.type === 'income' ? 'Entrata' : 'Spesa', icon: c.icon || 'Tag', color: c.color })), d.categoryIds, (ids) => patch({ categoryIds: ids }))} />
          <SelectRow label="Tag" leading={<IconTile icon="Hash" color="purple" />} value={summary(names(d.tagIds, tags))} placeholder="Tutti"
            onPress={() => pick('Tag', tags.map((t) => ({ id: t.id, label: t.name })), d.tagIds, (ids) => patch({ tagIds: ids }), false)} />
        </Section>
        <Section title="Importo" list={false}>
          <div className="mv-2col">
            <TextField value={min} onChange={setMin} placeholder="Min" inputMode="decimal" enterKeyHint="next" aria-label="Importo minimo" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget.closest('.mv-2col')?.querySelectorAll('input')[1] as HTMLElement | undefined)?.focus({ preventScroll: true }); } }} />
            <TextField value={max} onChange={setMax} placeholder="Max" inputMode="decimal" enterKeyHint="done" aria-label="Importo massimo" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); blurActive(); } }} />
          </div>
        </Section>
        <Section>
          <Row title="Solo da rivedere" subtitle="Movimenti classificati dall’AI" accessory={<Switch checked={d.review} onChange={(v) => patch({ review: v })} aria-label="Solo da rivedere" />} />
          <Row title="Solo in attesa di sync" subtitle="Salvati offline" accessory={<Switch checked={d.offline} onChange={(v) => patch({ offline: v })} aria-label="Solo in attesa di sincronizzazione" />} />
        </Section>
        <Section footer="Con un ordinamento diverso dalla data vengono caricati tutti i movimenti.">
          <SelectRow label="Ordina per" leading={<IconTile icon="ListFilter" color="gray" />} selected={d.sortBy} onSelect={(v) => patch({ sortBy: v as SortOption })}
            options={(Object.keys(SORT_LABEL) as SortOption[]).map((k) => ({ value: k, label: SORT_LABEL[k] }))} />
        </Section>
      </div>
    </Sheet>
  );
}
export const openFilters = () => presentSheet(<FiltersSheet />);
