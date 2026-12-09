import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNav, presentSheet, haptic } from '@/app';
import { Page, NavBar, Section, Row, IconTile, IconButton, Segmented, Money, ProgressBar, Badge, SkeletonRows, EmptyState, Banner, Button, formatDate } from '@/ui';
import type { Loan } from '@/types/api';
import { useLoans, refreshAll, errMsg } from './data';
import { loanTitle } from './kit';
import { LoanFormSheet } from './LoanFormSheet';
import { ConvertLoanSheet } from './ConvertLoanSheet';

const remainingOf = (l: Loan) => Math.max(0, (l.amount || 0) - (l.totalRepaid || 0));

export default function Loans() {
  const nav = useNav();
  const qc = useQueryClient();
  const [status, setStatus] = useState<'active' | 'closed'>('active');
  const { data, isLoading, error, refetch } = useLoans();
  const rows = useMemo(() => (data || []).filter((l) => l.status === status).sort((a, b) => b.loanDate.localeCompare(a.loanDate)), [data, status]);
  const owed = useMemo(() => {
    const m = new Map<string, number>();
    (data || []).filter((l) => l.status === 'active').forEach((l) => m.set(l.currency, (m.get(l.currency) || 0) + remainingOf(l)));
    return [...m.entries()].filter(([, v]) => v > 0);
  }, [data]);
  const add = () => { haptic('light'); presentSheet(<LoanFormSheet />); };

  return (
    <Page onRefresh={() => refreshAll(qc)}>
      <NavBar title="Prestiti" back={{ label: 'Altro', onClick: () => nav.pop() }} trailing={<IconButton icon="Plus" label="Nuovo prestito" onClick={add} />} />
      <div className="mg-pad">
        {owed.length > 0 && (
          <div className="mg-sum">
            <span className="t-subhead t-label-2">Da riavere</span>
            <span className="t-title2">{owed.map(([c, v]) => <Money key={c} value={v} currency={c} />)}</span>
          </div>
        )}
        <Segmented<'active' | 'closed'> value={status} onChange={setStatus} aria-label="Stato prestiti" options={[{ value: 'active', label: 'Attivi' }, { value: 'closed', label: 'Chiusi' }]} />
        {isLoading && <SkeletonRows count={4} />}
        {error && !data && <Banner tone="negative" title="Impossibile caricare i prestiti" message={errMsg(error)} action={<Button size="small" variant="tinted" onClick={() => refetch()}>Riprova</Button>} />}
        {data && rows.length === 0 && (
          <EmptyState icon="HandCoins" title={status === 'active' ? 'Nessun prestito attivo' : 'Nessun prestito chiuso'}
            message={status === 'active' ? 'Registra i soldi che presti per tenere traccia di cosa devi riavere.' : undefined}
            action={status === 'active' ? <Button onClick={add}>Nuovo prestito</Button> : undefined} />
        )}
        {rows.length > 0 && (
          <Section>
            {rows.map((l) => {
              const rem = remainingOf(l);
              return (
                <Row key={l.id} leading={<IconTile icon={l.categoryIcon || 'HandCoins'} color={l.categoryColor} seed={l.id} />}
                  title={loanTitle(l)}
                  subtitle={<>{l.fromAccountName ? `${l.fromAccountName} · ` : ''}{formatDate(l.loanDate)}{l.isPending && <> · <span className="mg-pill-pending">In coda</span></>}</>}
                  value={status === 'active' ? <Money value={rem} currency={l.currency} /> : <Money value={l.amount} currency={l.currency} />}
                  accessory="chevron" onClick={() => nav.push(`/more/loans/${l.id}`)}>
                  {status === 'active' && l.amount > 0 && <ProgressBar className="mg-bar" value={(l.totalRepaid || 0) / l.amount} tone="positive" aria-label="Restituito" />}
                </Row>
              );
            })}
          </Section>
        )}
        <Section footer="Trasforma una spesa già registrata in un prestito, senza duplicare il movimento.">
          <Row title="Converti da movimento" leading={<IconTile icon="Repeat" color="orange" />} accessory="chevron" onClick={() => presentSheet(<ConvertLoanSheet />)} />
        </Section>
      </div>
    </Page>
  );
}
