import { useState } from 'react';
import { Sheet, useSheetControls, presentSheet, toast, haptic, confirmDiscard } from '@/app';
import { Button, TextField, Stack, Banner, Money, Delta, formatMoney, formatNumber } from '@/ui';
import { MetricInfo } from '@/features/metrics/MetricInfo';
import { holdingPnl } from '@/features/metrics/calc';
import { api } from '@/lib/api';
import { useInvalidateWealth, type Holding } from './data';

const parse = (s: string) => Number(s.trim().replace(/\s/g, '').replace(',', '.'));

function HoldingSheet({ holding }: { holding: Holding }) {
  const { dismiss } = useSheetControls();
  const invalidate = useInvalidateWealth();
  const [qty, setQty] = useState(String(holding.quantity).replace('.', ','));
  const [cost, setCost] = useState(String(holding.costBasis).replace('.', ','));
  const [ticker, setTicker] = useState(holding.ticker);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = parse(qty), c = parse(cost);
  const valid = Number.isFinite(q) && q >= 0 && Number.isFinite(c) && c >= 0 && ticker.trim().length > 0;
  const dirty = q !== holding.quantity || c !== holding.costBasis || ticker.trim().toUpperCase() !== holding.ticker;

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true); setError(null);
    try {
      await api.wealth.updateHolding(holding.id, { quantity: q, costBasis: c, ticker: ticker.trim() });
      haptic('success');
      dismiss();
      toast.success('Posizione aggiornata');
      // price refresh = read-only call to the price provider; do not block the UI on it
      api.wealth.refreshPrices().catch(() => undefined).finally(() => { void invalidate(); });
      void invalidate();
    } catch {
      haptic('error');
      setError('Impossibile salvare. Controlla i valori e la connessione.');
      setBusy(false);
    }
  };

  return (
    <Sheet
      detent="large"
      title={holding.ticker}
      leading={<Button variant="plain" size="small" onClick={dismiss}>Annulla</Button>}
      footer={<Button fullWidth loading={busy} disabled={!valid || !dirty} onClick={save}>Salva</Button>}
      onDismissAttempt={() => (dirty && !busy ? confirmDiscard() : true)}
    >
      <Stack gap={16} style={{ padding: '4px 16px 16px' }}>
        <div>
          <div className="t-headline">{holding.name}</div>
          <div className="t-footnote t-label-2">{holding.isin} · ultimo prezzo {holding.lastPrice != null ? formatMoney(holding.lastPrice) : 'n/d'}</div>
        </div>
        {Number.isFinite(q) && Number.isFinite(c) && (() => {
          const m = holdingPnl(q, c, holding.lastPrice);
          return (
            <div className="t-footnote" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 16, rowGap: 6 }}>
              <span className="t-label-2">Quote × prezzo {holding.lastPrice != null ? formatMoney(holding.lastPrice) : 'n/d'}</span><span style={{ textAlign: 'right' }}><Money value={m.value} /></span>
              <span className="t-label-2">Costo medio</span><span style={{ textAlign: 'right' }}>{m.avgCost != null ? formatMoney(m.avgCost) : '—'} · {formatNumber(q, 2)} quote</span>
              <span className="t-label-2">Profitto / perdita <MetricInfo metric="holding" /></span>
              <span style={{ textAlign: 'right' }}><Money value={m.pnl} sign="always" colored />{m.pnlPct != null && <> <Delta value={m.pnlPct} /></>}</span>
            </div>
          );
        })()}
        {!holding.quantityConfirmed && (
          <Banner tone="warning" title="Quote stimate" message="Inserisci le quote esatte per confermarle." />
        )}
        {error && <Banner tone="negative" title={error} />}
        <TextField label="Quote" value={qty} onChange={setQty} inputMode="decimal" enterKeyHint="next" autoComplete="off"
          error={Number.isFinite(q) && q >= 0 ? undefined : 'Valore non valido'} />
        <TextField label="Costo base totale (€)" value={cost} onChange={setCost} inputMode="decimal" enterKeyHint="next" autoComplete="off"
          hint={q > 0 && Number.isFinite(c) ? `Costo medio ${formatMoney(c / q)} per quota` : undefined}
          error={Number.isFinite(c) && c >= 0 ? undefined : 'Valore non valido'} />
        <TextField label="Ticker" value={ticker} onChange={setTicker} autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          enterKeyHint="done" autoComplete="off" hint="Simbolo Yahoo, es. SWDA.MI o EUNL.DE" onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} />
      </Stack>
    </Sheet>
  );
}

export function openHolding(h: Holding) { presentSheet(<HoldingSheet holding={h} />); }
