import { useState } from 'react';
import { Sheet, useSheetControls, presentSheet, toast, haptic, confirmDiscard } from '@/app';
import { Button, TextField, Stack, Banner } from '@/ui';
import { api } from '@/lib/api';
import { num, useInvalidateWealth, type WealthSettings } from './data';

const fmt = (v: unknown) => String(num(v)).replace('.', ',');
const parse = (s: string) => Number(s.trim().replace(/\s/g, '').replace(',', '.'));

function SettingsSheet({ settings }: { settings: WealthSettings }) {
  const { dismiss } = useSheetControls();
  const invalidate = useInvalidateWealth();
  const [base, setBase] = useState(fmt(settings.fineco_base_capital));
  const [cash, setCash] = useState(fmt(settings.fineco_cash_residual));
  const [adj, setAdj] = useState(fmt(settings.kraken_initial_capital_adjust));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const vals = { fineco_base_capital: parse(base), fineco_cash_residual: parse(cash), kraken_initial_capital_adjust: parse(adj) };
  const valid = Object.values(vals).every(Number.isFinite);
  const dirty = vals.fineco_base_capital !== num(settings.fineco_base_capital) || vals.fineco_cash_residual !== num(settings.fineco_cash_residual)
    || vals.kraken_initial_capital_adjust !== num(settings.kraken_initial_capital_adjust);

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true); setError(false);
    try {
      await api.wealth.updateSettings(vals);
      haptic('success'); dismiss(); toast.success('Impostazioni salvate'); void invalidate();
    } catch { haptic('error'); setError(true); setBusy(false); }
  };

  return (
    <Sheet detent="large" title="Impostazioni patrimonio"
      leading={<Button variant="plain" size="small" onClick={dismiss}>Annulla</Button>}
      footer={<Button fullWidth loading={busy} disabled={!valid || !dirty} onClick={save}>Salva</Button>}
      onDismissAttempt={() => (dirty && !busy ? confirmDiscard() : true)}>
      <Stack gap={16} style={{ padding: '4px 16px 16px' }}>
        {error && <Banner tone="negative" title="Salvataggio non riuscito" message="Controlla i valori e la connessione." />}
        <TextField label="Capitale base Fineco (€)" value={base} onChange={setBase} inputMode="decimal" autoComplete="off" enterKeyHint="next" hint="Capitale versato alla data base; i giroconti successivi si sommano." />
        <TextField label="Liquidità residua Fineco (€)" value={cash} onChange={setCash} inputMode="decimal" autoComplete="off" enterKeyHint="next" />
        <TextField label="Rettifica capitale Kraken (€)" value={adj} onChange={setAdj} inputMode="decimal" autoComplete="off" enterKeyHint="done"
          hint="Aggiunta al versato dedotto dai giroconti verso il conto Kraken." />
      </Stack>
    </Sheet>
  );
}

export function openWealthSettings(settings: WealthSettings) { presentSheet(<SettingsSheet settings={settings} />); }
