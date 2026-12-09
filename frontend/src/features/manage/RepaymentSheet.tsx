import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSheetControls, toast, haptic } from '@/app';
import { TextField, AmountField, DateField, SelectRow, Section, IconTile, Money, Row } from '@/ui';
import type { Loan } from '@/types/api';
import { FormSheet, pickOption, todayISO } from './kit';
import { useAccounts, refreshAll, errMsg } from './data';
import { addRepayment } from './loanOps';

export function RepaymentSheet({ loan }: { loan: Loan }) {
  const qc = useQueryClient();
  const { dismiss } = useSheetControls();
  const { data: accounts = [] } = useAccounts();
  const remaining = Math.max(0, (loan.amount || 0) - (loan.totalRepaid || 0));
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState<number | null>(loan.fromAccountId);
  const [date, setDate] = useState(todayISO());
  const [desc, setDesc] = useState('');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  const account = accounts.find((a) => a.id === accountId);
  const num = parseFloat(amount);
  const amountErr = !(num > 0) ? 'Inserisci un importo maggiore di zero' : '';
  const accErr = !account ? 'Scegli il conto che riceve il denaro' : '';
  const valid = !amountErr && !accErr;

  const save = async () => {
    setTried(true);
    if (!valid) { haptic('error'); return; }
    setSaving(true);
    try {
      const r = await addRepayment(loan, { amount: num, currency: loan.currency, toAccountId: account!.id, repaymentDate: new Date(date).toISOString(), description: desc.trim() || undefined });
      haptic('success');
      if (r.queued) toast('Rimborso salvato offline', { kind: 'offline' }); else toast.success('Rimborso registrato');
      await refreshAll(qc); dismiss();
    } catch (e) { haptic('error'); toast.error(errMsg(e)); setSaving(false); }
  };

  return (
    <FormSheet title="Nuovo rimborso" dirty={!!(amount || desc)} saving={saving} canSave={!tried || valid} saveLabel="Registra rimborso" onSave={save}>
      <AmountField label="Importo restituito" value={amount} onChange={setAmount} currency={loan.currency} autoFocus sign="income" error={tried ? amountErr : undefined}
        hint={remaining > 0 ? undefined : 'Il prestito è già stato interamente restituito.'} />
      {remaining > 0 && (
        <Section>
          <Row title="Ancora da restituire" value={<Money value={remaining} currency={loan.currency} />}
            accessory={<button type="button" className="t-subhead" style={{ color: 'var(--accent)' }} onClick={() => { haptic('selection'); setAmount(String(remaining)); }}>Tutto</button>} />
        </Section>
      )}
      <Section>
        <SelectRow label="Sul conto" value={account?.name} error={tried ? accErr : undefined} leading={account ? <IconTile icon={account.icon || 'Wallet'} color="blue" seed={account.id} /> : undefined}
          onPress={async () => { const v = await pickOption({ title: 'Sul conto', selected: account?.id, options: accounts.map((a) => ({ value: a.id, label: a.name, subtitle: a.currency, icon: a.icon || 'Wallet', color: 'blue' })) }); if (typeof v === 'number') setAccountId(v); }} />
        <DateField label="Data" value={date} onChange={setDate} max={todayISO()} />
      </Section>
      <TextField label="Nota (facoltativa)" value={desc} onChange={setDesc} placeholder="Es. bonifico, contanti" maxLength={80} autoCapitalize="sentences" />
    </FormSheet>
  );
}
