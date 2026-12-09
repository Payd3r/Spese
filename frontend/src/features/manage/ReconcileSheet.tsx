import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSheetControls, toast, haptic } from '@/app';
import { AmountField, Section, Row, Switch, Money } from '@/ui';
import type { Account } from '@/types/api';
import { api, isFullyOnline } from '@/lib/api';
import { FormSheet, OfflineNotice } from './kit';
import { refreshAll, errMsg } from './data';

export function ReconcileSheet({ account }: { account: Account }) {
  const qc = useQueryClient();
  const { dismiss } = useSheetControls();
  const [val, setVal] = useState('');
  const [neg, setNeg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const online = isFullyOnline();
  const target = val === '' ? NaN : (neg ? -1 : 1) * parseFloat(val);
  const diff = Number.isFinite(target) ? Math.round((target - (account.balance || 0)) * 100) / 100 : NaN;
  const err = tried && !Number.isFinite(target) ? 'Inserisci il saldo reale' : undefined;

  const save = async () => {
    setTried(true);
    if (!Number.isFinite(target)) { haptic('error'); return; }
    if (!online) { toast.error('Serve la connessione per riconciliare'); return; }
    setSaving(true);
    try {
      const r = await api.accounts.reconcile(account.id, target);
      haptic('success');
      toast.success(r.data?.adjusted === false ? 'Il saldo era già allineato' : 'Saldo allineato');
      await refreshAll(qc); dismiss();
    } catch (e) { haptic('error'); toast.error(errMsg(e)); setSaving(false); }
  };

  return (
    <FormSheet title="Riconcilia saldo" detent="large" dirty={val !== ''} saving={saving} canSave={online} saveLabel="Allinea saldo" onSave={save}>
      {!online && <OfflineNotice>La riconciliazione richiede la connessione.</OfflineNotice>}
      <div className="mg-hero">
        <span className="t-footnote t-label-2">{account.name} · saldo nell'app</span>
        <Money value={account.balance || 0} currency={account.currency} hero />
      </div>
      <AmountField label="Saldo reale" value={val} onChange={(c) => setVal(c)} currency={account.currency} autoFocus error={err}
        sign={neg ? 'expense' : 'neutral'} hint="Inserisci il saldo che vedi nella tua banca." />
      <Section><Row title="Saldo negativo" accessory={<Switch checked={neg} onChange={setNeg} aria-label="Saldo negativo" />} /></Section>
      {Number.isFinite(diff) && (
        <Section footer={diff === 0 ? 'Nessuna rettifica necessaria.' : 'Verrà creato un movimento "Rettifica saldo" nella categoria Altro.'}>
          <Row title="Differenza" value={<Money value={diff} currency={account.currency} sign="always" colored />} />
        </Section>
      )}
    </FormSheet>
  );
}
