import { useState } from 'react';
import { Sheet, useSheetControls, presentSheet, toast, haptic, confirmDiscard } from '@/app';
import { Button, AmountField, Stack, Banner, Money, formatMoney } from '@/ui';
import { api } from '@/lib/api';
import { useInvalidateWealth } from './data';

interface Props { accountId: number; name: string; currency: string; balance: number }

function ReconcileSheet({ accountId, name, currency, balance }: Props) {
  const { dismiss } = useSheetControls();
  const invalidate = useInvalidateWealth();
  const [value, setValue] = useState(balance.toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = Number(value);
  const valid = value !== '' && value !== '-' && Number.isFinite(target);
  const diff = valid ? Math.round((target - balance) * 100) / 100 : 0;

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true); setError(null);
    try {
      const r = await api.accounts.reconcile(accountId, target);
      haptic('success');
      dismiss();
      toast.success(r.data?.adjusted ? 'Saldo riconciliato' : 'Il saldo era già corretto');
      void invalidate();
    } catch {
      haptic('error'); setError('Riconciliazione non riuscita. Riprova.'); setBusy(false);
    }
  };

  return (
    <Sheet
      detent="medium"
      title="Riconcilia saldo"
      leading={<Button variant="plain" size="small" onClick={dismiss}>Annulla</Button>}
      footer={<Button fullWidth loading={busy} disabled={!valid || diff === 0} onClick={save}>Riconcilia</Button>}
      onDismissAttempt={() => (diff !== 0 && !busy ? confirmDiscard() : true)}
    >
      <Stack gap={16} style={{ padding: '4px 16px 16px' }}>
        <div className="t-subhead t-label-2">{name} · saldo registrato <Money value={balance} currency={currency} style={{ color: "var(--label)" }} /></div>
        {error && <Banner tone="negative" title={error} />}
        <AmountField label="Saldo reale" value={value} currency={currency} sign="neutral" autoFocus onChange={(c) => setValue(c)} onEnter={save} />
        <p className="t-footnote t-label-2" style={{ margin: 0 }}>
          {diff === 0 ? 'Inserisci il saldo che vedi in banca: verrà creata una rettifica per la differenza.'
            : `Verrà creato un movimento «Rettifica saldo» di ${formatMoney(diff, { currency, sign: 'always' })}.`}
        </p>
      </Stack>
    </Sheet>
  );
}

/** Opens the "Riconcilia saldo" sheet for an account (fetches name/balance if not provided). */
export function openReconcile(accountId: number, info?: Partial<Props>) {
  void (async () => {
    let { name, currency, balance } = info ?? {};
    if (name == null || currency == null || balance == null) {
      try {
        const a = (await api.accounts.getOne(accountId)).data;
        const acc = a.account ?? a;
        name = acc.name; currency = acc.currency; balance = Number(acc.balance);
      } catch { toast.error('Impossibile caricare il conto'); return; }
    }
    presentSheet(<ReconcileSheet accountId={accountId} name={name!} currency={currency!} balance={balance!} />);
  })();
}
