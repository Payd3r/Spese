/** Formatting helpers (it-IT). */
const LOCALE = 'it-IT';
const fmtCache = new Map<string, Intl.NumberFormat>();
function nf(key: string, opts: Intl.NumberFormatOptions) {
  let f = fmtCache.get(key);
  if (!f) { f = new Intl.NumberFormat(LOCALE, opts); fmtCache.set(key, f); }
  return f;
}

export interface MoneyOpts {
  currency?: string;
  /** 'auto' = only negatives, 'always' = +/−, 'never' = absolute value */
  sign?: 'auto' | 'always' | 'never';
  /** hide cents when integer */
  trim?: boolean;
  decimals?: number;
}

export function formatMoney(value: number, o: MoneyOpts = {}): string {
  const { currency = 'EUR', sign = 'auto', trim = false, decimals } = o;
  if (!Number.isFinite(value)) return '—'; // mai 0/NaN/Infinity: dato mancante
  const v = value;
  const abs = Math.abs(v);
  const d = decimals ?? (trim && Number.isInteger(abs) ? 0 : 2);
  const s = nf(`c${currency}${d}`, { style: 'currency', currency, useGrouping: 'always' as unknown as boolean, minimumFractionDigits: d, maximumFractionDigits: d }).format(sign === 'never' ? abs : abs);
  const rounded0 = Math.round(abs * 10 ** d) === 0;
  if (sign === 'never' || rounded0) return s;
  if (v < 0) return `−${s}`;
  return sign === 'always' ? `+${s}` : s;
}

/** Splits into parts so the hero can render cents smaller. */
export function moneyParts(value: number, currency = 'EUR') {
  const parts = nf(`c${currency}2`, { style: 'currency', currency, useGrouping: 'always' as unknown as boolean, minimumFractionDigits: 2, maximumFractionDigits: 2 }).formatToParts(Math.abs(value));
  let main = '', cents = '', cur = '', dec = '';
  let seenDec = false;
  for (const p of parts) {
    if (p.type === 'currency') cur = p.value;
    else if (p.type === 'decimal') { dec = p.value; seenDec = true; }
    else if (p.type === 'fraction') cents += p.value;
    else if (p.type === 'literal' && /\s/.test(p.value)) continue;
    else if (!seenDec) main += p.value;
  }
  return { main, dec, cents, currency: cur, negative: value < 0 && Math.round(Math.abs(value) * 100) > 0, currencyFirst: parts[0]?.type === 'currency' };
}

export function formatCompact(value: number, o: { currency?: string; decimals?: number } = {}): string {
  const s = nf(`k${o.decimals ?? 1}`, { notation: 'compact', maximumFractionDigits: o.decimals ?? 1 }).format(value);
  if (!o.currency) return s;
  const sym = nf(`s${o.currency}`, { style: 'currency', currency: o.currency, maximumFractionDigits: 0 }).formatToParts(0).find(p => p.type === 'currency')?.value ?? o.currency;
  return `${s} ${sym}`;
}

export function formatNumber(value: number, decimals = 0) {
  return nf(`n${decimals}`, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

export function formatPercent(ratio: number | null | undefined, decimals = 0, signed = false) {
  if (ratio == null || !Number.isFinite(ratio)) return '—';
  const s = nf(`p${decimals}`, { style: 'percent', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(Math.abs(ratio));
  if (ratio < 0 && Math.round(Math.abs(ratio) * 10 ** (decimals + 2)) > 0) return `−${s}`;
  return signed && ratio > 0 ? `+${s}` : s;
}

/** Parse "1.234,50" / "12,5" / "12.5" -> number (NaN if empty). */
export function parseAmount(input: string): number {
  if (!input) return NaN;
  let s = input.replace(/\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return parseFloat(s);
}

/* ---------- dates ---------- */
type D = Date | string | number;
const toDate = (d: D) => (d instanceof Date ? d : new Date(d));
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayDiff = (a: Date, b: Date) => Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 864e5);

export function formatDate(d: D, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Intl.DateTimeFormat(LOCALE, o).format(toDate(d));
}

/** "Oggi" / "Ieri" / "Domani" / "lun 3 dic" (+ year when not current). */
export function formatDayRelative(d: D, now: Date = new Date()): string {
  const date = toDate(d);
  const diff = dayDiff(date, now);
  if (diff === 0) return 'Oggi';
  if (diff === -1) return 'Ieri';
  if (diff === 1) return 'Domani';
  const o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
  if (date.getFullYear() !== now.getFullYear()) o.year = 'numeric';
  return new Intl.DateTimeFormat(LOCALE, o).format(date).replace(',', '').replace(/\.$/, '');
}

export function formatTime(d: D) {
  return new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' }).format(toDate(d));
}

export function formatMonth(d: D, long = true) {
  return new Intl.DateTimeFormat(LOCALE, { month: long ? 'long' : 'short', year: 'numeric' }).format(toDate(d));
}

/** "adesso", "5 min fa", "2 h fa", "ieri", else short date. */
export function formatAgo(d: D, now: Date = new Date()): string {
  const date = toDate(d);
  const s = Math.round((now.getTime() - date.getTime()) / 1000);
  if (s < 45) return 'adesso';
  if (s < 3600) return `${Math.round(s / 60)} min fa`;
  if (s < 86400 && dayDiff(date, now) === 0) return `${Math.round(s / 3600)} h fa`;
  return formatDayRelative(date, now);
}

/** yyyy-mm-dd in local time */
export function toISODate(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
