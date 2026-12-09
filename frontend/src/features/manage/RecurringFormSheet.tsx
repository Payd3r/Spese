import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSheetControls, toast, toastUndo, confirmDestructive, haptic } from '@/app';
import { TextField, AmountField, Segmented, Stepper, SelectRow, Section, Row, Switch, IconTile, Button } from '@/ui';
import { api, isFullyOnline } from '@/lib/api';
import { isVisibleTransactionCategory, sortCategoriesByUsage } from '@/lib/cacheManager';
import { FormSheet, pickOption, OfflineNotice } from './kit';
import { useAccounts, useCategories, refreshAll, errMsg, type Recurring } from './data';

export const FREQ_LABEL = { monthly: 'Mensile', quarterly: 'Trimestrale', yearly: 'Annuale' } as const;
const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
export const monthName = (m: number) => MONTHS[(m - 1 + 12) % 12];

export function RecurringFormSheet({ item }: { item?: Recurring }) {
  const qc = useQueryClient();
  const { dismiss } = useSheetControls();
  const { data: accounts = [] } = useAccounts();
  const { data: cats = [] } = useCategories();
  const expense = useMemo(() => sortCategoriesByUsage(cats.filter((c) => c.type === 'expense' && isVisibleTransactionCategory(c))), [cats]);
  const edit = !!item;
  const init = { title: item?.title ?? '', amount: item ? String(item.amount) : '', frequency: item?.frequency ?? 'monthly', day: item?.dayOfMonth ?? 1, month: item?.startMonth ?? 1, accountId: item?.accountId ?? null, categoryId: item?.categoryId ?? null, active: item?.active ?? true };
  const [title, setTitle] = useState(init.title);
  const [amount, setAmount] = useState(init.amount);
  const [frequency, setFrequency] = useState<Recurring['frequency']>(init.frequency);
  const [day, setDay] = useState(init.day);
  const [month, setMonth] = useState(init.month);
  const [accountId, setAccountId] = useState<number | null>(init.accountId);
  const [categoryId, setCategoryId] = useState<number | null>(init.categoryId);
  const [active, setActive] = useState(init.active);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const online = isFullyOnline();

  const account = accounts.find((a) => a.id === accountId);
  const category = cats.find((c) => c.id === categoryId);
  const num = parseFloat(amount);
  const errs = { title: !title.trim() ? 'Inserisci un nome' : '', amount: !(num > 0) ? 'Inserisci un importo maggiore di zero' : '' };
  const valid = !errs.title && !errs.amount;
  const dirty = title !== init.title || amount !== init.amount || frequency !== init.frequency || day !== init.day || month !== init.month || accountId !== init.accountId || categoryId !== init.categoryId || active !== init.active;
  const payload = () => ({ title: title.trim(), amount: num, frequency, dayOfMonth: day, startMonth: frequency === 'monthly' ? 1 : month, accountId, categoryId, active });

  const save = async () => {
    setTried(true);
    if (!valid) { haptic('error'); return; }
    if (!online) { toast.error('Serve la connessione per salvare'); return; }
    setSaving(true);
    try {
      await api.analytics.saveRecurring(payload(), item?.id);
      haptic('success'); toast.success(edit ? 'Ricorrente aggiornata' : 'Ricorrente creata');
      await refreshAll(qc); dismiss();
    } catch (e) { haptic('error'); toast.error(errMsg(e)); setSaving(false); }
  };
  const remove = async () => {
    if (!item) return;
    if (!online) { toast.error('Serve la connessione per eliminare'); return; }
    if (!(await confirmDestructive({ title: `Eliminare "${item.title}"?`, label: 'Elimina ricorrente' }))) return;
    try {
      await api.analytics.deleteRecurring(item.id);
      haptic('success'); await refreshAll(qc); dismiss();
      toastUndo('Ricorrente eliminata', async () => {
        try { const { id: _id, ...rest } = item; await api.analytics.saveRecurring(rest); await refreshAll(qc); } catch (e) { toast.error(errMsg(e)); }
      });
    } catch (e) { haptic('error'); toast.error(errMsg(e)); }
  };

  const pickAccount = async () => { const v = await pickOption({ title: 'Conto', selected: accountId, allowNone: 'Nessuno', options: accounts.map((a) => ({ value: a.id, label: a.name, subtitle: a.currency, icon: a.icon || 'Wallet', color: 'blue' })) }); if (v !== undefined) setAccountId(v as number | null); };
  const pickCategory = async () => { const v = await pickOption({ title: 'Categoria', selected: categoryId, allowNone: 'Nessuna', options: expense.map((c) => ({ value: c.id, label: c.name, icon: c.icon, color: c.color })) }); if (v !== undefined) setCategoryId(v as number | null); };
  const pickMonth = async () => { const v = await pickOption({ title: 'Mese di partenza', selected: month, options: MONTHS.map((m, i) => ({ value: i + 1, label: m })) }); if (typeof v === 'number') setMonth(v); };

  return (
    <FormSheet title={edit ? 'Modifica ricorrente' : 'Nuova ricorrente'} dirty={dirty} saving={saving} canSave={online && (!tried || valid)} saveLabel={edit ? 'Salva' : 'Crea ricorrente'} onSave={save}>
      {!online && <OfflineNotice>Le spese ricorrenti si gestiscono solo online.</OfflineNotice>}
      <AmountField label="Importo" value={amount} onChange={setAmount} sign="expense" autoFocus={!edit} error={tried ? errs.amount : undefined} />
      <TextField label="Nome" value={title} onChange={setTitle} placeholder="Es. Affitto, Netflix" maxLength={60} error={tried ? errs.title : undefined} autoCapitalize="sentences" />
      <Segmented<Recurring['frequency']> value={frequency} onChange={setFrequency} aria-label="Frequenza" options={(Object.keys(FREQ_LABEL) as Array<keyof typeof FREQ_LABEL>).map((k) => ({ value: k, label: FREQ_LABEL[k] }))} />
      <Section footer={day > 28 ? 'Nei mesi più corti viene usato l\'ultimo giorno disponibile.' : undefined}>
        <Row title="Giorno del mese" value={day} accessory={<Stepper value={day} onChange={(v) => { haptic('selection'); setDay(v); }} min={1} max={31} label="giorno" />} />
        {frequency !== 'monthly' && <SelectRow label={frequency === 'yearly' ? 'Mese' : 'Primo mese'} value={monthName(month)} onPress={pickMonth} />}
        <SelectRow label="Conto" value={account?.name} placeholder="Nessuno" leading={account ? <IconTile icon={account.icon || 'Wallet'} color="blue" seed={account.id} /> : undefined} onPress={pickAccount} />
        <SelectRow label="Categoria" value={category?.name} placeholder="Nessuna" leading={category ? <IconTile icon={category.icon || 'Tag'} color={category.color} seed={category.id} /> : undefined} onPress={pickCategory} />
        <Row title="Attiva" accessory={<Switch checked={active} onChange={setActive} aria-label="Attiva" />} />
      </Section>
      {edit && <Button className="mg-danger" variant="destructive" fullWidth size="medium" onClick={remove}>Elimina ricorrente</Button>}
    </FormSheet>
  );
}
