import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNav, useScreenActive, openNewTransaction } from '@/app';
import { Page, NavBar, Section, Row, IconTile, IconButton, Money, SkeletonRows, EmptyState, Banner, Button, formatDate } from '@/ui';
import { fetchTransfers, refreshAll, errMsg, type TransferItem } from './data';

const PAGE = 40;

export default function Transfers() {
  const nav = useNav();
  const qc = useQueryClient();
  const active = useScreenActive();
  const [items, setItems] = useState<TransferItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async (reset: boolean, offset = 0) => {
    try {
      const r = await fetchTransfers(offset, PAGE);
      setItems((prev) => {
        if (reset || !prev) return r.items;
        const seen = new Set(prev.map((x) => x.key));
        return [...prev, ...r.items.filter((x) => !seen.has(x.key))];
      });
      setMore(r.more); setErr('');
    } catch (e) { setErr(errMsg(e, 'Impossibile caricare i giroconti')); setItems((p) => p ?? []); }
  }, []);
  useEffect(() => { if (active) void load(true); }, [active, load]);

  const next = async () => { setLoadingMore(true); await load(false, items?.length ?? 0); setLoadingMore(false); };

  return (
    <Page onRefresh={async () => { await load(true); await refreshAll(qc); }}>
      <NavBar title="Giroconti" back={{ label: 'Altro', onClick: () => nav.pop() }} trailing={<IconButton icon="Plus" label="Nuovo giroconto" onClick={() => openNewTransaction('transfer')} />} />
      <div className="mg-pad">
        {items === null && <SkeletonRows count={5} />}
        {err && <Banner tone="negative" title="Errore" message={err} action={<Button size="small" variant="tinted" onClick={() => load(true)}>Riprova</Button>} />}
        {items && items.length === 0 && !err && <EmptyState icon="ArrowLeftRight" title="Nessun giroconto" message="I trasferimenti tra i tuoi conti compariranno qui." action={<Button onClick={() => openNewTransaction('transfer')}>Nuovo giroconto</Button>} />}
        {items && items.length > 0 && (
          <Section footer="Sono coppie di movimenti collegati; per modificarli o eliminarli apri il movimento in Movimenti.">
            {items.map((t) => (
              <Row key={t.key} leading={<IconTile icon="ArrowLeftRight" color="gray" />}
                title={`${t.fromName ?? '—'} → ${t.toName ?? '—'}`}
                subtitle={`${formatDate(t.date)}${t.note ? ` · ${t.note}` : ''}${t.paired ? '' : ' · incompleto'}`}
                value={<Money value={t.amount} currency={t.currency} />}
                accessory={t.txIds[0] ? 'chevron' : undefined} onClick={() => nav.push(`/moves/${t.txIds[0]}`)} />
            ))}
          </Section>
        )}
        {more && <div className="mg-more"><Button variant="tinted" size="medium" loading={loadingMore} onClick={next}>Carica altri</Button></div>}
      </div>
    </Page>
  );
}
