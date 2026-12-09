import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSheetControls, toast, haptic } from '@/app';
import { TextField, Section, Row, Switch, Field, IconTile, Segmented, Button } from '@/ui';
import type { Category } from '@/types/api';
import { api, isFullyOnline } from '@/lib/api';
import { FormSheet, IconPicker, ColorPicker, CATEGORY_ICONS, OfflineNotice } from './kit';
import { refreshAll, errMsg, useCategories } from './data';
import { deleteCategory } from './categoryOps';
import { categoryToken } from '@/ui';

export function CategoryFormSheet({ category, defaultType = 'expense' }: { category?: Category; defaultType?: 'expense' | 'income' }) {
  const qc = useQueryClient();
  const { dismiss } = useSheetControls();
  const { data: all } = useCategories();
  const edit = !!category;
  const init = { name: category?.name ?? '', icon: category?.icon?.startsWith('lucide:') ? category.icon : 'lucide:Tag', color: categoryToken(category?.color, category?.id ?? 'x') as string, excl: !!category?.excludeFromTotals, type: category?.type ?? defaultType };
  const [name, setName] = useState(init.name);
  const [icon, setIcon] = useState(init.icon);
  const [color, setColor] = useState<string>(category?.color ? init.color : 'blue');
  const [excl, setExcl] = useState(init.excl);
  const [type, setType] = useState(init.type);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const online = isFullyOnline();

  const dirty = name !== init.name || icon !== init.icon || (category?.color ? color !== init.color : color !== 'blue') || excl !== init.excl || type !== init.type;
  const dup = (all || []).some((c) => c.type === type && c.id !== category?.id && c.name.trim().toLowerCase() === name.trim().toLowerCase());
  const nameErr = !name.trim() ? 'Inserisci un nome' : name.trim().length > 30 ? 'Massimo 30 caratteri' : dup ? 'Esiste già una categoria con questo nome' : '';

  const save = async () => {
    setTried(true);
    if (nameErr) { haptic('error'); return; }
    if (!online) { toast.error('Serve la connessione per salvare una categoria'); return; }
    setSaving(true);
    try {
      const body = { name: name.trim(), icon, color, excludeFromTotals: excl };
      if (edit) await api.categories.update(category!.id, body); else await api.categories.create({ ...body, type });
      haptic('success'); toast.success(edit ? 'Categoria aggiornata' : 'Categoria creata');
      await refreshAll(qc); dismiss();
    } catch (e) { haptic('error'); toast.error(errMsg(e)); setSaving(false); }
  };

  return (
    <FormSheet title={edit ? 'Modifica categoria' : 'Nuova categoria'} dirty={dirty} saving={saving} canSave={online && (!tried || !nameErr)} onSave={save} saveLabel={edit ? 'Salva' : 'Crea categoria'}>
      {!online && <OfflineNotice>Creare o modificare categorie richiede la connessione.</OfflineNotice>}
      <div className="mg-preview"><IconTile icon={icon} color={color} size={44} /><span className="t-headline">{name.trim() || 'Nome categoria'}</span></div>
      {!edit && <Segmented<'expense' | 'income'> value={type} onChange={setType} aria-label="Tipo" options={[{ value: 'expense', label: 'Spesa' }, { value: 'income', label: 'Entrata' }]} />}
      <TextField label="Nome" value={name} onChange={setName} placeholder="Es. Spesa alimentare" maxLength={30} error={tried ? nameErr : undefined} autoCapitalize="sentences" />
      <Field label="Icona"><IconPicker value={icon} onChange={setIcon} icons={CATEGORY_ICONS} /></Field>
      <Field label="Colore"><ColorPicker value={color} onChange={setColor} /></Field>
      <Section footer="Utile per giroconti, rimborsi o movimenti che non sono vere spese o entrate.">
        <Row title="Escludi dai totali" accessory={<Switch checked={excl} onChange={(v) => { haptic('selection'); setExcl(v); }} aria-label="Escludi dai totali" />} />
      </Section>
      {edit && <Button className="mg-danger" variant="destructive" fullWidth size="medium" onClick={async () => { if (all && await deleteCategory(category!, all, qc)) dismiss(); }}>Elimina categoria</Button>}
    </FormSheet>
  );
}
