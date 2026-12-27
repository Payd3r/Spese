import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cx } from './lib/cx';
import { Icon } from './Icon';
import { InlineError } from './feedback';
import { formatDate } from './lib/format';

/**
 * autoFocus that is safe inside sliding sheets: the native attribute focuses while the sheet is still off-screen and iOS then
 * scrolls the overflow:hidden ancestors to "reveal" the input, leaving the sheet stuck under the keyboard.
 * Here we wait for the slide-in to settle and focus without Safari's own scroll.
 */
function useSafeAutoFocus(ref: React.RefObject<HTMLElement>, enabled?: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const el = ref.current; if (!el) return;
    const t = window.setTimeout(() => {
      el.focus({ preventScroll: true });
      for (let p = el.parentElement; p; p = p.parentElement) { if (p.scrollTop && getComputedStyle(p).overflowY === 'hidden') p.scrollTop = 0; }
    }, el.closest('.nv-sheet') ? 420 : 30);
    return () => window.clearTimeout(t);
  }, [enabled, ref]);
}

/** Notify native/keyboard about focus changes. */
function emit(type: 'ui:field-focus' | 'ui:field-blur', el: HTMLElement) {
  window.dispatchEvent(new CustomEvent(type, { detail: { el } }));
}
const fieldEvents = (onFocus?: React.FocusEventHandler<any>, onBlur?: React.FocusEventHandler<any>) => ({
  onFocus: (e: React.FocusEvent<any>) => { emit('ui:field-focus', e.currentTarget); onFocus?.(e); },
  onBlur: (e: React.FocusEvent<any>) => { emit('ui:field-blur', e.currentTarget); onBlur?.(e); },
});

/* ---------- Field wrapper ---------- */
export interface FieldProps {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  htmlFor?: string;
  errorId?: string;
  hintId?: string;
  children: React.ReactNode;
  className?: string;
}
export function Field({ label, hint, error, htmlFor, errorId, hintId, children, className }: FieldProps) {
  return (
    <div className={cx('ui-field', className)}>
      {label && <label className="t-footnote t-label-2 ui-field-label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {error ? <InlineError id={errorId}>{error}</InlineError> : hint ? <p id={hintId} className="t-footnote t-label-2 ui-field-hint">{hint}</p> : null}
    </div>
  );
}

function useFieldIds(id?: string) {
  const auto = useId();
  const base = id ?? auto;
  return { id: base, errorId: `${base}-err`, hintId: `${base}-hint` };
}
const describedBy = (ids: { errorId: string; hintId: string }, error: unknown, hint: unknown) => (error ? ids.errorId : hint ? ids.hintId : undefined);

/* ---------- TextField ---------- */
export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'size'> {
  value: string;
  onChange: (value: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  clearable?: boolean;
}
export function TextField({ value, onChange, label, hint, error, leading, trailing, clearable, className, id, onFocus, onBlur, enterKeyHint = 'done', autoComplete = 'off', autoFocus, ...p }: TextFieldProps) {
  const ids = useFieldIds(id);
  const ref = useRef<HTMLInputElement>(null);
  useSafeAutoFocus(ref, autoFocus);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={ids.id} errorId={ids.errorId} hintId={ids.hintId} className={className}>
      <div className={cx('ui-input', !!error && 'has-error')}>
        {leading && <span className="ui-input-lead">{leading}</span>}
        <input ref={ref} id={ids.id} value={value} onChange={(e) => onChange(e.target.value, e)} enterKeyHint={enterKeyHint} autoComplete={autoComplete}
          aria-invalid={!!error || undefined} aria-describedby={describedBy(ids, error, hint)} {...fieldEvents(onFocus, onBlur)} {...p} />
        {clearable && value && !p.disabled && (
          <button type="button" className="ui-input-clear" aria-label="Cancella" onPointerDown={(e) => e.preventDefault()}
            onClick={() => { onChange('', null as never); ref.current?.focus(); }}><Icon name="X" size={12} strokeWidth={3} /></button>
        )}
        {trailing && <span className="ui-input-trail">{trailing}</span>}
      </div>
    </Field>
  );
}

/* ---------- TextArea ---------- */
export interface TextAreaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> {
  value: string;
  onChange: (value: string) => void;
  label?: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode;
  minRows?: number; maxRows?: number;
}
export function TextArea({ value, onChange, label, hint, error, minRows = 3, maxRows = 10, className, id, onFocus, onBlur, ...p }: TextAreaProps) {
  const ids = useFieldIds(id);
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const t = ref.current; if (!t) return;
    t.style.height = 'auto';
    const lh = 22;
    t.style.height = `${Math.min(Math.max(t.scrollHeight, minRows * lh + 24), maxRows * lh + 24)}px`;
  }, [value, minRows, maxRows]);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={ids.id} errorId={ids.errorId} hintId={ids.hintId} className={className}>
      <div className={cx('ui-input is-area', !!error && 'has-error')}>
        <textarea ref={ref} id={ids.id} value={value} rows={minRows} onChange={(e) => onChange(e.target.value)} enterKeyHint="enter"
          aria-invalid={!!error || undefined} aria-describedby={describedBy(ids, error, hint)} {...fieldEvents(onFocus, onBlur)} {...p} />
      </div>
    </Field>
  );
}

/* ---------- AmountField ---------- */
export interface AmountFieldProps {
  /** canonical value: digits with "." decimal ("1234.5"), "" when empty */
  value: string;
  onChange: (canonical: string, numeric: number) => void;
  currency?: string;
  /** colours/prefixes the amount */
  sign?: 'expense' | 'income' | 'neutral';
  /** tappable currency chip (e.g. open picker) */
  onCurrencyPress?: () => void;
  label?: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode;
  autoFocus?: boolean; disabled?: boolean; id?: string; placeholder?: string;
  onFocus?: React.FocusEventHandler<HTMLInputElement>; onBlur?: React.FocusEventHandler<HTMLInputElement>;
  onEnter?: () => void;
  className?: string;
  maxDecimals?: number;
}
const CUR_SYMBOL: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', CHF: 'CHF', JPY: '¥' };
export function AmountField({ value, onChange, currency = 'EUR', sign = 'neutral', onCurrencyPress, label, hint, error, autoFocus, disabled, id, placeholder = '0,00', onFocus, onBlur, onEnter, className, maxDecimals = 2 }: AmountFieldProps) {
  const ids = useFieldIds(id);
  const inputRef = useRef<HTMLInputElement>(null);
  useSafeAutoFocus(inputRef, autoFocus);
  const [int, dec] = value.split('.');
  const display = value === '' ? '' : `${(int === '' ? 0 : Number(int)).toLocaleString('it-IT', { maximumFractionDigits: 0 })}${value.includes('.') ? ',' + (dec ?? '') : ''}`;
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    let t = e.target.value;
    const data = (e.nativeEvent as InputEvent).data;
    const caret = e.target.selectionStart ?? t.length;
    if (data === '.' && caret > 0 && t[caret - 1] === '.') t = t.slice(0, caret - 1) + ',' + t.slice(caret);
    else if (maxDecimals > 0 && data && data.length > 1 && !t.includes(',') && new RegExp(`^\\d+\\.\\d{1,${maxDecimals}}$`).test(t.trim())) t = t.trim().replace('.', ',');
    const hasComma = t.includes(',');
    const [a, ...rest] = t.replace(/\./g, '').split(',');
    let i = a.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    const d = rest.join('').replace(/\D/g, '').slice(0, maxDecimals);
    if (i.length > 12) i = i.slice(0, 12);
    const canon = i === '' && !hasComma ? '' : `${i === '' ? '0' : i}${hasComma && maxDecimals > 0 ? '.' + d : ''}`;
    onChange(canon, canon === '' ? NaN : parseFloat(canon));
  };
  const len = display.length;
  const fs = len > 13 ? 30 : len > 10 ? 38 : 48;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={ids.id} errorId={ids.errorId} hintId={ids.hintId} className={cx('ui-amount-field', className)}>
      <div className={cx('ui-amount', `sg-${sign}`, value !== '' && 'has-value', !!error && 'has-error')}>
        {sign === 'expense' && value !== '' && <span className="ui-amount-sign t-amount-hero" style={{ fontSize: fs }} aria-hidden>{'−'}</span>}
        <input ref={inputRef} id={ids.id} className="ui-amount-input t-amount-hero" style={{ fontSize: fs, width: `${Math.max(len, placeholder.length) + 0.6}ch` }} inputMode="decimal" enterKeyHint="done" autoComplete="off" autoCorrect="off"
          value={display} placeholder={placeholder} onChange={handle} disabled={disabled}
          aria-label={typeof label === 'string' ? label : 'Importo'} aria-invalid={!!error || undefined} aria-describedby={describedBy(ids, error, hint)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); onEnter?.(); } }}
          {...fieldEvents(onFocus, onBlur)} />
        {onCurrencyPress
          ? <button type="button" className="ui-amount-cur t-title3 pressable" onClick={onCurrencyPress} aria-label={`Valuta ${currency}, cambia`}>{CUR_SYMBOL[currency] ?? currency}<Icon name="ChevronDown" size={14} strokeWidth={2.5} /></button>
          : <span className="ui-amount-cur t-title3" aria-hidden>{CUR_SYMBOL[currency] ?? currency}</span>}
      </div>
    </Field>
  );
}

/* ---------- SearchField ---------- */
export interface SearchFieldProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  onCancel?: () => void;
  onSubmit?: (v: string) => void;
  autoFocus?: boolean;
  'aria-label'?: string;
  className?: string;
}
export function SearchField({ value, onChange, placeholder = 'Cerca', onCancel, onSubmit, autoFocus, className, ...a }: SearchFieldProps) {
  const [focus, setFocus] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useSafeAutoFocus(ref, autoFocus);
  const showCancel = focus;
  return (
    <form role="search" className={cx('ui-search', showCancel && 'is-focus', className)} onSubmit={(e) => { e.preventDefault(); onSubmit?.(value); ref.current?.blur(); }}>
      <label className="ui-search-box">
        <Icon name="Search" size={16} strokeWidth={2.25} className="ui-search-ico" />
        <input ref={ref} type="search" value={value} placeholder={placeholder} aria-label={a['aria-label'] ?? placeholder}
          inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          {...fieldEvents((e) => { setFocus(true); void e; }, () => setFocus(false))} />
        {value && <button type="button" className="ui-input-clear" aria-label="Cancella ricerca" onPointerDown={(e) => e.preventDefault()} onClick={() => onChange('')}><Icon name="X" size={12} strokeWidth={3} /></button>}
      </label>
      <button type="button" className="ui-search-cancel t-body" tabIndex={showCancel ? 0 : -1} aria-hidden={!showCancel}
        onPointerDown={(e) => e.preventDefault()} onClick={() => { onChange(''); ref.current?.blur(); onCancel?.(); }}>Annulla</button>
    </form>
  );
}

/* ---------- DateField ---------- */
export interface DateFieldProps {
  /** yyyy-mm-dd (or yyyy-mm-ddThh:mm for time) */
  value: string;
  onChange: (v: string) => void;
  label?: React.ReactNode;
  time?: boolean;
  min?: string; max?: string;
  error?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}
/** Row with compact date pill; the native iOS picker (wheel/calendar) opens from the invisible input. */
export function DateField({ value, onChange, label = 'Data', time, min, max, error, disabled, className }: DateFieldProps) {
  const ids = useFieldIds();
  const shown = value ? (time ? formatDate(value, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : formatDate(value)) : 'Seleziona';
  return (
    <div className={cx('ui-row ui-datefield', className)}>
      <label className="t-body ui-row-main" htmlFor={ids.id}><span className="ui-row-title">{label}</span></label>
      <span className="ui-datepill t-body tabular">
        {shown}
        <input id={ids.id} type={time ? 'datetime-local' : 'date'} value={value} min={min} max={max} disabled={disabled} aria-invalid={!!error || undefined}
          aria-describedby={error ? ids.errorId : undefined} onChange={(e) => onChange(e.target.value)} {...fieldEvents()} />
      </span>
      {error && <InlineError id={ids.errorId}>{error}</InlineError>}
    </div>
  );
}

/* ---------- SelectRow ---------- */
export interface SelectRowProps {
  label: React.ReactNode;
  /** text shown at right */
  value?: React.ReactNode;
  placeholder?: string;
  leading?: React.ReactNode;
  /** opens a picker sheet (preferred) */
  onPress?: () => void;
  /** or inline native select */
  options?: Array<{ value: string; label: string }>;
  selected?: string;
  onSelect?: (v: string) => void;
  disabled?: boolean;
  error?: React.ReactNode;
}
export function SelectRow({ label, value, placeholder = 'Seleziona', leading, onPress, options, selected, onSelect, disabled, error }: SelectRowProps) {
  const ids = useFieldIds();
  const text = options ? options.find(o => o.value === selected)?.label : value;
  const right = <span className={cx(!text && 't-label-3')}>{text ?? placeholder}</span>;
  const chev = <Icon name="ChevronRight" size={18} strokeWidth={2.5} className="ui-row-chev" />;
  if (options) {
    return (
      <div role="listitem" className={cx('ui-row is-action ui-selectrow', leading && 'has-lead')} aria-disabled={disabled || undefined}>
        {leading && <span className="ui-row-lead">{leading}</span>}
        <span className="ui-row-main"><label className="t-body ui-row-title" htmlFor={ids.id}>{label}</label></span>
        <span className="t-body t-label-2 ui-row-value">{right}</span>
        <span className="ui-row-acc">{chev}</span>
        <select id={ids.id} className="ui-select-native" value={selected ?? ''} disabled={disabled} onChange={(e) => onSelect?.(e.target.value)} {...fieldEvents()}>
          {!selected && <option value="" disabled>{placeholder}</option>}
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    );
  }
  return (
    <button type="button" role="listitem" className={cx('ui-row is-action ui-selectrow', leading && 'has-lead', !!error && 'has-error')} onClick={onPress} disabled={disabled} aria-haspopup="dialog">
      {leading && <span className="ui-row-lead">{leading}</span>}
      <span className="ui-row-main"><span className="t-body ui-row-title">{label}</span></span>
      <span className="t-body t-label-2 ui-row-value">{right}</span>
      <span className="ui-row-acc">{chev}</span>
    </button>
  );
}
