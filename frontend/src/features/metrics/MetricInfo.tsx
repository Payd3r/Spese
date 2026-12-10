import { Sheet, useSheetControls, presentSheet } from '@/app';
import { Button, IconButton, Stack } from '@/ui';
import { METRICS, type MetricKey } from './definitions';

function InfoSheet({ k }: { k: MetricKey }) {
  const { dismiss } = useSheetControls();
  const m = METRICS[k];
  return (
    <Sheet detent="medium" title="Come si calcola" footer={<Button fullWidth variant="tinted" onClick={dismiss}>Chiudi</Button>}>
      <Stack gap={12} style={{ padding: '4px 16px 16px' }}>
        <div className="t-headline">{m.title}</div>
        <div className="t-body">{m.formula}</div>
        {m.notes.map((n) => <p key={n} className="t-footnote t-label-2" style={{ margin: 0 }}>{n}</p>)}
      </Stack>
    </Sheet>
  );
}

export const openMetricInfo = (k: MetricKey) => presentSheet(<InfoSheet k={k} />);

/** ⓘ discreto: apre lo sheet «Come si calcola» della metrica. */
export function MetricInfo({ metric, className }: { metric: MetricKey; className?: string }) {
  return <IconButton icon="Info" label={`Come si calcola: ${METRICS[metric].title}`} variant="plain" size={44} className={className}
    style={{ margin: '-12px -10px', color: 'var(--label-3)' }} onClick={() => openMetricInfo(metric)} />;
}
