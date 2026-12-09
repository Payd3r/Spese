import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSheetControls, toast, haptic } from '@/app';
import { TextField, AmountField, DateField, SelectRow, Section, IconTile } from '@/ui';
import { isVisibleTransactionCategory, sortCategoriesByUsage } from '@/lib/cacheManager';
import { FormSheet, pickOption, todayISO } from './kit';
import { useAccounts, useCategories, refreshAll, errMsg } from './data';
import { createLoan } from './loanOps';

export function LoanFormSheet() {
  const qc = useQueryClient();
  const { dismiss } = useSheetControls();
  const { data: accounts = [] } = useAccounts();
  const { data: cats = [] } = useCategories();
  const expense = useMemo(() => sortCategoriesByUsage(cats.filter((c) => c.type === 'expense' && isVisibleTransactionCategory(c))), [cats]);
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  const account = accounts.find((a) => a.id === (accountId ?? accounts.find((x) => x.kind !== 'investment')?.id));
  const category = expense.find((c) => c.id === (categoryId ?? expense.find((c2) => c2.name.toLowerCase() === 'altro')?.id ?? expense[0]?.id));
  const num = parseFloat(amount);
  const errs = {
    note: !note.trim() ? 'Indica a chi o per cosa' : '',
    amount: !(num > 0) ? 'Inserisci un importo maggiore di zero' : '',
    account: !account ? 'Scegli il conto da cui esce il denaro' : '',
    category: !category ? 'Scegli una categoria' : '',
  };
  const valid = !Object.values(errs).some(Boolean);
  const dirty = !!(note || amount || accountId || categoryId || date !== todayISO());

  const save = async () => {
    setTried(true);
    if (!valid) { haptic('error'); return; }
    setSaving(true);
    try {
      const r = await createLoan({
        title: note.trim(), note: note.trim(), amount: num, currency: account!.currency,
        fromAccountId: account!.id, categoryId: category!.id, loanDate: new Date(date).toISOString(),
      });
      haptic('success');
      if (r.queued) toast('Prestito salvato offline', { kind: 'offline' }); else toast.success('Prestito creato');
      await refreshAll(qc); dismiss();
    } catch (e) { haptic('error'); toast.error(errMsg(e)); setSaving(false); }
  };

  return (
    <FormSheet title="Nuovo prestito" dirty={dirty} saving={saving} canSave={!tried || valid} saveLabel="Crea prestito" onSave={save}>
      <AmountField label="Importo prestato" value={amount} onChange={setAmount} currency={account?.currency ?? 'EUR'} autoFocus error={tried ? errs.amount : undefined} sign="expense" />
      <TextField label="A chi / per cosa" value={note} onChange={setNote} placeholder="Es. Marco, cena di sabato" maxLength={80} error={tried ? errs.note : undefined} autoCapitalize="sentences" />
      <Section>
        <SelectRow label="Da conto" value={account?.name} error={tried ? errs.account : undefined} leading={account ? <IconTile icon={account.icon || 'Wallet'} color="blue" seed={account.id} /> : undefined}
          onPress={async () => { const v = await pickOption({ title: 'Da conto', selected: account?.id, options: accounts.map((a) => ({ value: a.id, label: a.name, subtitle: a.currency, icon: a.icon || 'Wallet', color: 'blue' })) }); if (typeof v === 'number') setAccountId(v); }} />
        <SelectRow label="Categoria" value={category?.name} error={tried ? errs.category : undefined} leading={category ? <IconTile icon={category.icon || 'Tag'} color={category.color} seed={category.id} /> : undefined}
          onPress={async () => { const v = await pickOption({ title: 'Categoria', selected: category?.id, options: expense.map((c) => ({ value: c.id, label: c.name, icon: c.icon, color: c.color })) }); if (typeof v === 'number') setCategoryId(v); }} />
        <DateField label="Data" value={date} onChange={setDate} max={todayISO()} />
      </Section>
      {tried && (errs.account || errs.category) && <p role="alert" className="t-footnote t-negative">{errs.account || errs.category}</p>}
    </FormSheet>
  );
}
