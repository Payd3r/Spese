import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNav, useLongPressMenu, useIsDesktop, presentSheet, haptic, toast } from '@/app';
import { Page, NavBar, Section, Row, IconTile, IconButton, Segmented, Badge, SkeletonRows, EmptyState, Banner, Button, Icon } from '@/ui';
import type { Category } from '@/types/api';
import { useCategories, refreshAll, errMsg } from './data';
import { CategoryFormSheet } from './CategoryFormSheet';
import { deleteCategory } from './categoryOps';

function CatRow({ c, all }: { c: Category; all: Category[] }) {
  const qc = useQueryClient();
  const edit = () => presentSheet(<CategoryFormSheet category={c} />);
  const lp = useLongPressMenu(() => c.isSystem ? [] : [
    { label: 'Modifica', icon: 'Pencil', onSelect: edit },
    { label: 'Elimina', icon: 'Trash2', destructive: true, onSelect: () => { void deleteCategory(c, all, qc); } },
  ]);
  const n = c.usageCount || 0;
  return (
    <Row {...(c.isSystem ? {} : lp)} leading={<IconTile icon={c.icon || 'Tag'} color={c.color} seed={c.id} />}
      title={c.name} subtitle={`${n} moviment${n === 1 ? 'o' : 'i'}`}
      value={c.excludeFromTotals ? <Badge>Esclusa</Badge> : undefined}
      accessory={c.isSystem ? <Icon name="Lock" size={16} className="t-label-3" /> : 'chevron'}
      onClick={c.isSystem ? () => toast('Categoria di sistema, non modificabile') : edit} />
  );
}

export default function Categories() {
  const nav = useNav();
  const isDesktop = useIsDesktop();
  const qc = useQueryClient();
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const { data, isLoading, error, refetch } = useCategories();
  const rows = useMemo(() => (data || []).filter((c) => c.type === type), [data, type]);
  const mine = rows.filter((c) => !c.isSystem);
  const sys = rows.filter((c) => c.isSystem);
  const add = () => { haptic('light'); presentSheet(<CategoryFormSheet defaultType={type} />); };

  return (
    <Page className="mg-page" onRefresh={() => refreshAll(qc)}>
      <NavBar title="Categorie" back={isDesktop ? undefined : { label: 'Altro', onClick: () => nav.pop() }} trailing={<IconButton icon="Plus" label="Nuova categoria" onClick={add} />} />
      <div className="mg-pad">
        <Segmented<'expense' | 'income'> value={type} onChange={setType} aria-label="Tipo categoria" options={[{ value: 'expense', label: 'Spese' }, { value: 'income', label: 'Entrate' }]} />
        {isLoading && <SkeletonRows count={6} />}
        {error && !data && <Banner tone="negative" title="Impossibile caricare le categorie" message={errMsg(error)} action={<Button size="small" variant="tinted" onClick={() => refetch()}>Riprova</Button>} />}
        {data && mine.length === 0 && <EmptyState icon="Tag" title={type === 'expense' ? 'Nessuna categoria di spesa' : 'Nessuna categoria di entrata'} action={<Button onClick={add}>Nuova categoria</Button>} />}
        {mine.length > 0 && <Section title="Le tue categorie" className="mg-grid-list">{mine.map((c) => <CatRow key={c.id} c={c} all={data!} />)}</Section>}
        {sys.length > 0 && <Section title="Di sistema" className="mg-grid-list">{sys.map((c) => <CatRow key={c.id} c={c} all={data!} />)}</Section>}
      </div>
    </Page>
  );
}
