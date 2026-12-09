import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNav } from '@/app';
import { Sheet, presentSheet, useSheetControls, toast, haptic, blurActive, focusNoScroll } from '@/native';
import { Button, EmptyState, Icon, IconTile, Money, NavBar, Page, SelectRow, Section, SkeletonRows, TextField, formatDayRelative, cx } from '@/ui';
import { api } from '@/lib/api';
import { confirmReview, invalidateMoves, useCategories, useMovesChanged, useTags } from './data';
import { errMsg } from './model';
import { openCategoryPicker, openTagPicker } from './pickers';
import { SwipeRow } from './rows';
import './moves.css';

interface ReviewItem {
  id: number; title: string; rawDescription?: string; note?: string; amount: number; type: 'income' | 'expense'; transactionDate: string;
  categoryId: number; categoryName: string; categoryIcon?: string; accountName: string; currency: string; tags: { id: number; name: string }[];
}

function CorrectSheet({ item, onDone }: { item: ReviewItem; onDone: (id: number) => void }) {
  const { dismiss } = useSheetControls();
  const { data: cats = [] } = useCategories();
  const { data: allTags = [] } = useTags();
  const [title, setTitle] = useState(item.title);
  const [categoryId, setCategoryId] = useState(item.categoryId);
  const [tagIds, setTagIds] = useState<number[]>(item.tags.map((t) => t.id));
  const [busy, setBusy] = useState(false);
  const cat = cats.find((c) => c.id === categoryId);
  const save = async () => {
    setBusy(true); blurActive();
    try {
      await api.ai.correct(item.id, { categoryId, title: title.trim() || undefined, tagIds });
      haptic('success'); toast.success('Corretto e confermato'); onDone(item.id); dismiss();
    } catch (e) { toast.error(errMsg(e, 'Impossibile salvare la correzione')); setBusy(false); }
  };
  return (
    <Sheet detent="large" title="Correggi" leading={<Button variant="plain" size="medium" onClick={dismiss}>Annulla</Button>}
      footer={<Button fullWidth loading={busy} onClick={save} onPointerDown={(e) => e.preventDefault()}>Salva e conferma</Button>}>
      <div className="mv-form">
        <TextField value={title} onChange={setTitle} placeholder="Titolo" enterKeyHint="done" autoCapitalize="sentences" clearable onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); blurActive(); } }} />
        <Section>
          <SelectRow label="Categoria" value={cat?.name ?? item.categoryName} leading={<IconTile icon={cat?.icon || item.categoryIcon || 'Tag'} color={cat?.color} seed={categoryId} />}
            onPress={() => { blurActive(); openCategoryPicker({ type: item.type, selectedId: categoryId, onPick: (c) => setCategoryId(c.id) }); }} />
          <SelectRow label="Tag" value={tagIds.length ? allTags.filter((t) => tagIds.includes(t.id)).map((t) => t.name).join(', ') : undefined} placeholder="Nessuno" leading={<IconTile icon="Hash" color="purple" />}
            onPress={() => { blurActive(); openTagPicker(tagIds, setTagIds); }} />
        </Section>
        {item.rawDescription && <p className="t-footnote t-label-2 mv-err">Descrizione banca: {item.rawDescription}</p>}
      </div>
    </Sheet>
  );
}
void focusNoScroll;

export default function Review() {
  const nav = useNav();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['review'], networkMode: 'always', queryFn: async (): Promise<ReviewItem[]> => (await api.ai.review()).data, staleTime: 0, retry: 0 });
  useMovesChanged(() => { void qc.invalidateQueries({ queryKey: ['review'] }); });
  const [gone, setGone] = useState<number[]>([]);
  const items = (q.data ?? []).filter((i) => !gone.includes(i.id));
  const [busy, setBusy] = useState(false);
  const drop = (ids: number[]) => setGone((g) => [...g, ...ids]);

  const confirmOne = async (i: ReviewItem) => {
    drop([i.id]); haptic('success');
    try { await confirmReview([i.id]); } catch (e) { setGone((g) => g.filter((x) => x !== i.id)); toast.error(errMsg(e, 'Impossibile confermare')); }
  };
  const confirmAll = async () => {
    if (!items.length) return;
    setBusy(true);
    const ids = items.map((i) => i.id);
    try { await confirmReview(ids); drop(ids); haptic('success'); toast.success(`${ids.length} movimenti confermati`); } catch (e) { toast.error(errMsg(e, 'Impossibile confermare')); } finally { setBusy(false); }
  };
  const correct = (i: ReviewItem) => presentSheet(<CorrectSheet item={i} onDone={(id) => { drop([id]); invalidateMoves(); window.dispatchEvent(new Event('moves:review')); }} />);

  return (
    <Page onRefresh={async () => { await q.refetch(); }}>
      <NavBar title="Da rivedere" subtitle={items.length ? `${items.length} da confermare` : undefined} back={{ label: 'Movimenti', onClick: () => nav.pop() }}
        trailing={items.length > 1 ? <Button variant="plain" size="medium" loading={busy} onClick={confirmAll}>Conferma tutti</Button> : undefined} />
      {q.isLoading ? <div className="mv-section"><SkeletonRows count={6} /></div>
        : q.isError ? <EmptyState icon="WifiOff" title="Serve la connessione" message="L’Inbox AI si carica dal server." action={<Button variant="tinted" size="medium" onClick={() => q.refetch()}>Riprova</Button>} />
        : items.length === 0 ? <EmptyState icon="CheckCircle2" title="Tutto in ordine" message="Nessun movimento da rivedere." />
        : (
          <div className="mv-review-list" role="list">
            {items.map((i) => (
              <SwipeRow key={i.id}
                leading={[{ id: 'ok', label: 'Conferma', icon: 'Check', tone: 'accent', run: () => confirmOne(i) }]}
                trailing={[{ id: 'fix', label: 'Correggi', icon: 'Pencil', tone: 'gray', run: () => correct(i) }]}>
                <article role="listitem" className="mv-rev-card">
                  <div className="mv-rev-top">
                    <IconTile icon={i.categoryIcon || 'Tag'} seed={i.categoryId} size={36} circle />
                    <div className="mv-row-main">
                      <span className="t-body t-truncate">{i.title}</span>
                      <span className="t-footnote t-label-2 t-truncate">{i.categoryName} · {i.accountName} · {formatDayRelative(i.transactionDate)}</span>
                    </div>
                    <Money value={i.type === 'expense' ? -i.amount : i.amount} currency={i.currency} colored={i.type === 'income'} className="t-body" />
                  </div>
                  {(i.tags.length > 0 || i.rawDescription) && (
                    <p className={cx('t-footnote t-label-2 mv-rev-meta')}>{i.tags.map((t) => `#${t.name}`).join(' ')}{i.rawDescription ? `${i.tags.length ? ' · ' : ''}${i.rawDescription}` : ''}</p>
                  )}
                  <div className="mv-rev-actions">
                    <Button variant="tinted" size="medium" onClick={() => correct(i)} leading={<Icon name="Pencil" size={16} />}>Correggi</Button>
                    <Button size="medium" onClick={() => confirmOne(i)} leading={<Icon name="Check" size={16} strokeWidth={2.5} />}>Conferma</Button>
                  </div>
                </article>
              </SwipeRow>
            ))}
          </div>
        )}
    </Page>
  );
}
