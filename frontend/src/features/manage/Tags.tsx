import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNav, useLongPressMenu, presentSheet, useSheetControls, confirmDestructive, toast, haptic } from '@/app';
import { Page, NavBar, Section, Row, IconTile, IconButton, SkeletonRows, EmptyState, Banner, Button, TextField } from '@/ui';
import { api, isFullyOnline } from '@/lib/api';
import { FormSheet, OfflineNotice } from './kit';
import { useTags, refreshAll, errMsg, type Tag } from './data';

function TagFormSheet({ tag, existing }: { tag?: Tag; existing: Tag[] }) {
  const qc = useQueryClient();
  const { dismiss } = useSheetControls();
  const [name, setName] = useState(tag?.name ?? '');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const online = isFullyOnline();
  const clean = name.trim();
  const err = !clean ? 'Inserisci un nome' : clean.length > 30 ? 'Massimo 30 caratteri' : existing.some((t) => t.id !== tag?.id && t.name.toLowerCase() === clean.toLowerCase()) ? 'Esiste già un tag con questo nome' : '';
  const save = async () => {
    setTried(true);
    if (err) { haptic('error'); return; }
    if (!online) { toast.error('Serve la connessione'); return; }
    setSaving(true);
    try {
      if (tag) await api.ai.renameTag(tag.id, clean); else await api.ai.createTag(clean);
      haptic('success'); toast.success(tag ? 'Tag rinominato' : 'Tag creato');
      await refreshAll(qc); dismiss();
    } catch (e) { haptic('error'); toast.error(errMsg(e)); setSaving(false); }
  };
  return (
    <FormSheet title={tag ? 'Rinomina tag' : 'Nuovo tag'} detent="auto" dirty={clean !== (tag?.name ?? '')} saving={saving} canSave={online && (!tried || !err)} saveLabel={tag ? 'Salva' : 'Crea tag'} onSave={save}>
      {!online && <OfflineNotice>I tag si gestiscono solo online.</OfflineNotice>}
      <TextField label="Nome" value={name} onChange={setName} placeholder="Es. vacanze" autoFocus maxLength={30} autoCapitalize="none" error={tried ? err : undefined} />
    </FormSheet>
  );
}

function TagRow({ t, all }: { t: Tag; all: Tag[] }) {
  const qc = useQueryClient();
  const remove = async () => {
    if (!isFullyOnline()) { toast.error('Serve la connessione'); return; }
    if (!(await confirmDestructive({ title: `Eliminare il tag "${t.name}"?`, message: t.usage ? `Verrà rimosso da ${t.usage} moviment${t.usage === 1 ? 'o' : 'i'}.` : undefined, label: 'Elimina tag' }))) return;
    try { await api.ai.deleteTag(t.id); haptic('success'); toast.success('Tag eliminato'); await refreshAll(qc); } catch (e) { haptic('error'); toast.error(errMsg(e)); }
  };
  const edit = () => presentSheet(<TagFormSheet tag={t} existing={all} />);
  const lp = useLongPressMenu(() => [
    { label: 'Rinomina', icon: 'Pencil', onSelect: edit },
    { label: 'Elimina', icon: 'Trash2', destructive: true, onSelect: () => { void remove(); } },
  ]);
  return <Row {...lp} leading={<IconTile icon="Hash" color="indigo" />} title={t.name} subtitle={`${t.usage} moviment${t.usage === 1 ? 'o' : 'i'}`} accessory="chevron" onClick={edit} />;
}

export default function Tags() {
  const nav = useNav();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useTags();
  const add = () => { haptic('light'); presentSheet(<TagFormSheet existing={data || []} />); };
  return (
    <Page onRefresh={() => refreshAll(qc)}>
      <NavBar title="Tag" back={{ label: 'Altro', onClick: () => nav.pop() }} trailing={<IconButton icon="Plus" label="Nuovo tag" onClick={add} />} />
      <div className="mg-pad">
        {isLoading && <SkeletonRows count={4} />}
        {error && !data && <Banner tone="negative" title="Impossibile caricare i tag" message={errMsg(error)} action={<Button size="small" variant="tinted" onClick={() => refetch()}>Riprova</Button>} />}
        {data && data.length === 0 && <EmptyState icon="Hash" title="Nessun tag" message="I tag ti aiutano a raggruppare i movimenti oltre la categoria." action={<Button onClick={add}>Nuovo tag</Button>} />}
        {data && data.length > 0 && <Section footer="Tocca un tag per rinominarlo; tieni premuto per eliminarlo.">{data.map((t) => <TagRow key={t.id} t={t} all={data} />)}</Section>}
      </div>
    </Page>
  );
}
