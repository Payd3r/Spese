import { useMemo, useState, type ReactNode } from 'react';
import { Sheet, useSheetControls, presentSheet, confirmDiscard, haptic } from '@/app';
import { Button, Row, Section, IconTile, Icon, SearchField, EmptyState, Banner, categoryColor, CATEGORY_TOKENS, cx } from '@/ui';
import './manage.css';

/* ---------- form sheet scaffold ---------- */
export interface FormSheetProps {
  title: string;
  dirty: boolean;
  saving?: boolean;
  /** false disables the CTA (inline validation still shows after first attempt) */
  canSave?: boolean;
  saveLabel?: string;
  onSave: () => void | Promise<void>;
  children: ReactNode;
  detent?: 'medium' | 'large' | 'auto';
  /** render a div instead of a form (when children contain a nested form, e.g. SearchField) */
  noForm?: boolean;
}
/** Standard form sheet: Annulla (guarded) in header, single primary CTA in footer above the keyboard, dismiss-guard when dirty. */
export function FormSheet({ title, dirty, saving, canSave = true, saveLabel = 'Salva', onSave, children, detent = 'large', noForm }: FormSheetProps) {
  const { requestDismiss } = useSheetControls();
  return (
    <Sheet
      detent={detent} title={title}
      leading={<Button variant="plain" size="small" onClick={() => { void requestDismiss(); }}>Annulla</Button>}
      onDismissAttempt={() => (dirty && !saving ? confirmDiscard() : true)}
      footer={<Button fullWidth loading={saving} disabled={!canSave} onClick={() => { void onSave(); }}>{saveLabel}</Button>}
    >
      {noForm ? <div className="mg-sheet-pad">{children}</div> : (
        <form className="mg-sheet-pad" noValidate onSubmit={(e) => { e.preventDefault(); void onSave(); }}>
          {children}
          <button type="submit" hidden />
        </form>
      )}
    </Sheet>
  );
}

/* ---------- option picker sheet (Promise based) ---------- */
export interface PickOption<T> { value: T; label: string; subtitle?: string; icon?: string; color?: string | null }
interface PickOpts<T> { title: string; message?: string; options: PickOption<T>[]; selected?: T | null; allowNone?: string }

function OptionSheet<T extends string | number>({ title, message, options, selected, allowNone, onPick, onClosed }: PickOpts<T> & { onPick: (v: T | null) => void; onClosed?: () => void }) {
  const { dismiss } = useSheetControls();
  const [q, setQ] = useState('');
  const list = useMemo(() => options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase())), [options, q]);
  const choose = (v: T | null) => { haptic('selection'); onPick(v); dismiss(); };
  return (
    <Sheet detent="medium" title={title} onClosed={onClosed} leading={<Button variant="plain" size="small" onClick={dismiss}>Chiudi</Button>}>
      <div className="mg-sheet-pad">
        {message && <p className="t-subhead t-label-2">{message}</p>}
        {options.length > 8 && <SearchField value={q} onChange={setQ} placeholder="Cerca" />}
        {list.length === 0 ? <EmptyState icon="Search" title="Nessun risultato" /> : (
          <Section>
            {allowNone && <Row title={allowNone} accessory={selected == null ? 'check' : undefined} onClick={() => choose(null)} />}
            {list.map((o) => (
              <Row key={String(o.value)} title={o.label} subtitle={o.subtitle}
                leading={o.icon ? <IconTile icon={o.icon} color={o.color} seed={String(o.value)} /> : undefined}
                accessory={o.value === selected ? 'check' : undefined} onClick={() => choose(o.value)} />
            ))}
          </Section>
        )}
      </div>
    </Sheet>
  );
}
/** Resolves with the chosen value, null for "none" (when allowNone), undefined when dismissed. */
export function pickOption<T extends string | number>(o: PickOpts<T>): Promise<T | null | undefined> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: T | null | undefined) => { if (!done) { done = true; resolve(v); } };
    presentSheet(<OptionSheet {...o} onPick={finish} onClosed={() => finish(undefined)} />);
  });
}

/* ---------- icon & color pickers ---------- */
export const CATEGORY_ICONS = ['ShoppingCart', 'Utensils', 'Coffee', 'Pizza', 'Home', 'Car', 'Plane', 'Zap', 'Droplets', 'Flame', 'Wifi', 'Smartphone', 'Tv', 'Film', 'Music', 'Gamepad2', 'Book', 'GraduationCap', 'Heart', 'Pill', 'Dumbbell', 'Shirt', 'ShoppingBag', 'Gift', 'Baby', 'Dog', 'Cat', 'Wrench', 'Briefcase', 'Laptop', 'Camera', 'Headphones', 'Landmark', 'CreditCard', 'Banknote', 'PiggyBank', 'TrendingUp', 'Receipt', 'Percent', 'HandCoins', 'Coins', 'Star', 'MapPin', 'TreePine', 'Sun', 'Moon', 'Tag', 'Smile'];
export const ACCOUNT_ICONS = ['Wallet', 'Landmark', 'CreditCard', 'Banknote', 'PiggyBank', 'Coins', 'Bitcoin', 'TrendingUp', 'Briefcase', 'Home', 'Building', 'Smartphone', 'ShoppingBag', 'Car', 'Plane', 'Heart', 'Star', 'Scale'];

export function IconPicker({ value, onChange, icons, label = 'Icona' }: { value: string; onChange: (v: string) => void; icons: string[]; label?: string }) {
  const sel = value.replace(/^lucide:/, '');
  return (
    <div role="radiogroup" aria-label={label} className="mg-grid">
      {icons.map((n) => (
        <button key={n} type="button" role="radio" aria-checked={sel === n} aria-label={n} className={cx('mg-cell', sel === n && 'is-on')} onClick={() => { haptic('selection'); onChange(`lucide:${n}`); }}>
          <Icon name={n} size={22} />
        </button>
      ))}
    </div>
  );
}

const COLOR_LABELS: Record<string, string> = { red: 'Rosso', orange: 'Arancio', yellow: 'Giallo', green: 'Verde', mint: 'Menta', teal: 'Verde acqua', cyan: 'Ciano', blue: 'Blu', indigo: 'Indaco', purple: 'Viola', pink: 'Rosa', brown: 'Marrone', gray: 'Grigio' };
export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Colore" className="mg-grid">
      {CATEGORY_TOKENS.map((t) => (
        <button key={t} type="button" role="radio" aria-checked={value === t} aria-label={COLOR_LABELS[t]} className={cx('mg-cell mg-swatch', value === t && 'is-on')} onClick={() => { haptic('selection'); onChange(t); }}>
          <i style={{ background: categoryColor(t) }} />
        </button>
      ))}
    </div>
  );
}

/* ---------- misc ---------- */
export const OfflineNotice = ({ children }: { children?: string }) => (
  <Banner tone="warning" title="Sei offline" message={children ?? 'Questa operazione richiede la connessione.'} />
);

export const todayISO = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const loanTitle = (l: { note?: string; title: string }) => l.note || l.title;
