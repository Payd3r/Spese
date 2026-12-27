import { Banner, Button, Card, Delta, EmptyState, Icon, IconTile, Row, Skeleton, categoryColor } from '@/ui';
import { Money, formatPercent } from '@/ui';
import { useLongPressMenu, copyText } from '@/native';
import { nav } from '@/app';
import { movesQuery, type CatRow } from './model';

export function Section2({ title, children, action, className }: { title: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={className ? `ui-section ${className}` : 'ui-section'}>
      <div className="ui-section-head"><h2 className="t-footnote ui-section-title">{title}</h2>{action}</div>
      {children}
    </section>
  );
}

export function CardSkeleton({ h = 120 }: { h?: number }) {
  return <Card aria-busy="true" aria-label="Caricamento"><Skeleton height={h} radius={12} /></Card>;
}

export function SectionError({ onRetry, offline }: { onRetry: () => void; offline?: boolean }) {
  return (
    <Card>
      <EmptyState icon={offline ? 'WifiOff' : 'AlertCircle'} title={offline ? 'Sei offline' : 'Impossibile caricare'}
        message={offline ? 'Collegati per aggiornare.' : undefined}
        action={<Button variant="tinted" size="medium" onClick={onRetry}>Riprova</Button>} />
    </Card>
  );
}

export const OfflineNote = () => <Banner tone="warning" title="Offline" icon="WifiOff" />;

export function openMoves(f: { categoryId?: number; startDate?: string; endDate?: string; type?: 'income' | 'expense' }) {
  nav.push(`/moves?${movesQuery(f)}`, { filters: f });
}

export function CategoryRow({ row, range, type = 'expense' }: { row: CatRow; range: { startStr: string; endStr: string }; type?: 'income' | 'expense' }) {
  const lp = useLongPressMenu(() => [
    { label: 'Vedi movimenti', icon: <Icon name="Receipt" size={18} />, onSelect: () => openMoves({ categoryId: row.id, startDate: range.startStr, endDate: range.endStr, type }) },
    { label: 'Trend categoria', icon: <Icon name="TrendingUp" size={18} />, onSelect: () => nav.push(`/insights/category/${row.id}?type=${type}`) },
    { label: 'Copia importo', icon: <Icon name="Copy" size={18} />, onSelect: () => copyText(row.amount.toFixed(2).replace('.', ',')) },
  ]);
  return (
    <div {...lp} role="listitem">
      <Row
        leading={<IconTile icon={row.icon || 'Tag'} color={row.color} seed={row.id} />}
        title={row.name}
        subtitle={<span className="ins-sub"><span>{formatPercent(row.share, 0)}</span>{row.delta != null && <Delta value={row.delta} inverse={type === 'expense'} />}</span>}
        value={<Money value={row.amount} />}
        accessory="chevron"
        onClick={() => openMoves({ categoryId: row.id, startDate: range.startStr, endDate: range.endStr, type })}
        aria-label={`${row.name}, ${row.amount.toFixed(2)} euro. Apri movimenti`}
      />
    </div>
  );
}

export { categoryColor };
