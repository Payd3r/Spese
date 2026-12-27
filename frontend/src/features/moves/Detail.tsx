import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRoute, useNav, useIsDesktop } from '@/app';
import { Copyable, actionSheet, confirmDestructive, contextMenu, toast } from '@/native';
import { Banner, Button, EmptyState, Icon, IconTile, Money, NavBar, Page, Row, Section, Skeleton, formatDate, formatMoney, formatNumber, cx } from '@/ui';
import { changeCategory, copyAmount, copyTitle, duplicateMove, editMove, removeMoves, tagMoves } from './actions';
import { confirmReview, fetchMove, useMovesChanged } from './data';
import { type Move, errMsg, isBanked, isTransfer, needsReview, signed } from './model';
import { openTransaction } from './TransactionSheet';
import { api } from '@/lib/api';
import './moves.css';

export default function MoveDetail() {
  const { params, props } = useRoute();
  const nav = useNav();
  const isDesktop = useIsDesktop();
  const id = Number(params.id);
  const qc = useQueryClient();
  const seed = props.tx as Move | undefined;
  const q = useQuery({ queryKey: ['move', id], networkMode: 'always', queryFn: () => fetchMove(id), initialData: seed && seed.id === id ? seed : undefined, staleTime: 0, retry: 0 });
  useMovesChanged(() => { void qc.invalidateQueries({ queryKey: ['move', id] }); });
  const m = q.data ?? null;
  const back = { label: 'Movimenti', onClick: () => nav.pop() };

  if (q.isLoading && !m) {
    return (
      <Page className="mv-detail-page"><NavBar title="Movimento" large={false} back={back} />
        <div className="mv-detail-hero"><Skeleton circle height={64} /><Skeleton width={160} height={44} radius={10} /><Skeleton width={120} height={16} /></div>
        <div className="mv-pad"><Skeleton height={240} radius={16} /></div>
      </Page>
    );
  }
  if (!m) {
    return (
      <Page className="mv-detail-page"><NavBar title="Movimento" large={false} back={back} />
        <EmptyState icon="Receipt" title="Movimento non trovato" message={q.error ? errMsg(q.error, 'Impossibile caricarlo.') : 'Potrebbe essere stato eliminato.'}
          action={<Button variant="tinted" size="medium" onClick={() => nav.pop()}>Torna ai movimenti</Button>} />
      </Page>
    );
  }

  const transfer = isTransfer(m);
  const cur = m.accountCurrency || 'EUR';
  const value = transfer ? Math.abs(m.amount) : signed(m);
  const rate = m.originalAmount && m.originalCurrency ? m.amount / m.originalAmount : null;

  const copyMenu = async (e: React.MouseEvent) => {
    const acts = [
      { id: 'title', label: 'Copia titolo', icon: <Icon name="FileText" size={18} /> },
      { id: 'amount', label: 'Copia importo', icon: <Icon name="Banknote" size={18} /> },
      ...(m.note ? [{ id: 'note', label: 'Copia nota', icon: <Icon name="FileText" size={18} /> }] : []),
      { id: 'id', label: 'Copia ID movimento', icon: <Icon name="Hash" size={18} /> },
    ];
    const r = isDesktop
      ? await contextMenu({ anchor: e.currentTarget as HTMLElement, preview: false, align: 'right', actions: acts })
      : await actionSheet({ title: 'Copia', actions: acts });
    const { copyText } = await import('@/native');
    if (r === 'title') copyTitle(m); else if (r === 'amount') copyAmount(m);
    else if (r === 'note' && m.note) copyText(m.note, 'Nota copiata'); else if (r === 'id') copyText(String(m.id), 'ID copiato');
  };
  const remove = async () => {
    if (!(await confirmDestructive({ title: 'Eliminare il movimento?', message: 'Potrai annullare per alcuni secondi.', label: 'Elimina' }))) return;
    removeMoves([m], () => qc.removeQueries({ queryKey: ['move', id] }));
    nav.pop();
  };
  const confirm = async () => {
    try { await confirmReview([m.id]); toast.success('Movimento confermato'); } catch (e) { toast.error(errMsg(e, 'Impossibile confermare')); }
  };
  void api;

  return (
    <Page className="mv-detail-page">
      <NavBar title="Movimento" large={false} back={back}
        trailing={!m.pending ? <Button variant="plain" size="medium" onClick={() => editMove(m)}>Modifica</Button> : undefined} />
      <div className="mv-detail-grid">
        <div className="mv-detail-left">
          <div className="mv-detail-hero">
            <IconTile icon={transfer ? 'ArrowLeftRight' : m.categoryIcon || 'Tag'} color={transfer ? 'gray' : m.categoryColor} seed={m.categoryId} size={64} circle />
            <Money hero value={value} currency={cur} sign={transfer ? 'never' : 'auto'} colored={!transfer} />
            {m.originalAmount && m.originalCurrency ? <span className="t-subhead t-label-2 tabular">{formatMoney(m.originalAmount, { currency: m.originalCurrency, sign: 'never' })}</span> : null}
            <Copyable value={m.title} label="Titolo copiato" className="t-title3 mv-detail-title">{m.title}</Copyable>
            <span className="t-subhead t-label-2">{formatDate(m.transactionDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>

          {m.pending && <div className="mv-banner"><Banner tone="warning" icon="WifiOff" title="In attesa di sincronizzazione" /></div>}
          {needsReview(m) && (
            <div className="mv-banner">
              <Banner tone="info" icon="Sparkles" title="Da rivedere" message="Categoria e titolo suggeriti dall’AI."
                action={<div className="mv-banner-actions">
                  <Button size="small" variant="tinted" onClick={() => openTransaction({ editing: m, onSaved: () => { void confirmReview([m.id]); } })}>Correggi</Button>
                  <Button size="small" onClick={confirm}>Conferma</Button>
                </div>} />
            </div>
          )}
        </div>

        <div className="mv-detail-right">
          <Section title="Dettagli">
            <Row leading={<IconTile icon={transfer ? 'ArrowLeftRight' : m.categoryIcon || 'Tag'} color={transfer ? 'gray' : m.categoryColor} seed={m.categoryId} />} title="Categoria" value={m.categoryName ?? '—'}
              onClick={!m.pending && !transfer ? () => changeCategory([m], () => void qc.invalidateQueries({ queryKey: ['move', id] })) : undefined} accessory={!m.pending && !transfer ? 'chevron' : undefined} />
            <Row leading={<IconTile icon="Wallet" color="blue" />} title="Conto" value={m.transferTo ? `${m.accountName} → ${m.transferTo}` : m.accountName ?? '—'} />
            <Row leading={<IconTile icon="Calendar" color="red" />} title="Data" value={formatDate(m.transactionDate)} />
            <Row leading={<IconTile icon="Hash" color="purple" />} title="Tag" value={m.tags.length ? m.tags.join(', ') : 'Nessuno'} onClick={!m.pending ? () => tagMoves([m], () => void qc.invalidateQueries({ queryKey: ['move', id] })) : undefined} accessory={!m.pending ? 'chevron' : undefined} />
            {m.note && m.note !== m.rawDescription && <Row leading={<IconTile icon="FileText" color="orange" />} title="Nota"><Copyable value={m.note} label="Nota copiata" className="t-subhead t-label-2 mv-note">{m.note}</Copyable></Row>}
          </Section>

          {(isBanked(m) || (rate && m.originalCurrency)) && (
            <Section title="Origine">
              {isBanked(m) && <Row leading={<IconTile icon="Landmark" color="teal" />} title="Descrizione banca"><Copyable value={m.rawDescription!} label="Riferimento copiato" className="t-subhead t-label-2 mv-note">{m.rawDescription}</Copyable></Row>}
              {rate && m.originalCurrency && <Row leading={<IconTile icon="Coins" color="green" />} title="Cambio" subtitle={`${formatMoney(m.originalAmount!, { currency: m.originalCurrency, sign: 'never' })} → ${formatMoney(m.amount, { currency: cur, sign: 'never' })}`}
                value={`1 ${m.originalCurrency} = ${formatNumber(rate, 4)} ${cur}`} />}
            </Section>
          )}

          <Section>
            {!m.pending && <Row leading={<IconTile icon="Pencil" color="blue" />} title="Modifica" accessory="chevron" onClick={() => editMove(m)} />}
            <Row leading={<IconTile icon="Copy" color="indigo" />} title="Duplica" accessory="chevron" onClick={() => duplicateMove(m)} />
            {!m.pending && !transfer && <Row leading={<IconTile icon="Tag" color="orange" />} title="Cambia categoria" accessory="chevron" onClick={() => changeCategory([m], () => void qc.invalidateQueries({ queryKey: ['move', id] }))} />}
            {!m.pending && <Row leading={<IconTile icon="Hash" color="purple" />} title="Gestisci tag" accessory="chevron" onClick={() => tagMoves([m], () => void qc.invalidateQueries({ queryKey: ['move', id] }))} />}
            <Row leading={<IconTile icon="FileText" color="gray" />} title="Copia…" accessory="chevron" onClick={copyMenu} />
          </Section>
          <Section>
            <Row leading={<IconTile icon="Trash2" color="red" />} title="Elimina movimento" destructive onClick={remove} />
          </Section>
          {!m.pending && (
            <p className={cx('t-footnote t-label-3 mv-meta')}>
              <Copyable value={String(m.id)} label="ID copiato">ID #{m.id}</Copyable>{m.createdAt ? ` · creato ${formatDate(m.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
            </p>
          )}
        </div>
      </div>
    </Page>
  );
}
