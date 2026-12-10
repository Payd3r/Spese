/**
 * Calcoli puri delle metriche (nessuna dipendenza da React/alias: testabili con `node --test`).
 * Definizioni documentate in docs/redesign/06-METRICS.md e mostrate in app da <MetricInfo/>.
 */
export type Period = 'day' | 'week' | 'month' | 'year';

const MON = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Intervallo di CALENDARIO fino a oggi: giorno, settimana da lunedì, mese dal 1°, anno dal 1° gennaio. */
export function periodBounds(period: Period, now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = end;
  if (period === 'week') start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - ((end.getDay() + 6) % 7));
  else if (period === 'month') start = new Date(end.getFullYear(), end.getMonth(), 1);
  else if (period === 'year') start = new Date(end.getFullYear(), 0, 1);
  return { start: isoDay(start), end: isoDay(end), label: rangeLabel(start, end) };
}

/** «10 dic», «1–10 dic», «30 nov – 6 dic», «1 gen – 10 dic 2026». */
export function rangeLabel(a: Date, b: Date) {
  const same = (x: Date, y: Date) => x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
  if (same(a, b)) return `${b.getDate()} ${MON[b.getMonth()]}`;
  if (a.getFullYear() !== b.getFullYear()) return `${a.getDate()} ${MON[a.getMonth()]} ${a.getFullYear()} – ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`;
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MON[b.getMonth()]}`;
  const isYear = a.getMonth() === 0 && a.getDate() === 1;
  return `${a.getDate()} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]}${isYear ? ` ${b.getFullYear()}` : ''}`;
}

export const PERIOD_TITLE: Record<Period, string> = { day: 'Oggi', week: 'Questa settimana', month: 'Questo mese', year: "Quest'anno" };

/** Variazione relativa (cur - prev) / prev. null se il periodo di confronto è 0, negativo o mancante. */
export function pctChange(cur: number, prev: number | null | undefined): number | null {
  if (prev == null || !Number.isFinite(prev) || !Number.isFinite(cur) || prev <= 0) return null;
  return (cur - prev) / prev;
}

/** Tasso di risparmio = (entrate − spese) / entrate. null se non ci sono entrate. */
export function savingsRate(income: number, expense: number): number | null {
  return income > 0 && Number.isFinite(income) && Number.isFinite(expense) ? (income - expense) / income : null;
}

export interface PaceInput { day: number; current: number; average: number; ratio: number | null; monthsUsed: number }
/** Testo del ritmo di spesa: spesa fino a oggi vs media dei mesi precedenti alla stessa data. */
export function paceCopy(p: PaceInput) {
  if (p.ratio == null || p.average <= 0) return { headline: 'Dati insufficienti', detail: 'Servono almeno un mese di spese precedente.', over: null as number | null };
  const over = p.ratio - 1;
  const headline = Math.abs(over) < 0.05 ? 'In linea con la media' : over > 0 ? `${Math.round(over * 100)}% sopra la media` : `${Math.round(-over * 100)}% sotto la media`;
  return { headline, detail: `Fino al giorno ${p.day} hai speso {current}; di solito, alla stessa data, {average} (media di ${p.monthsUsed} ${p.monthsUsed === 1 ? 'mese' : 'mesi'}).`, over };
}

/** Stato breve del ritmo: «+34% sul ritmo» / «−12% sul ritmo» / «In linea». null senza storico. */
export function paceShort(p: PaceInput): string | null {
  if (p.ratio == null || p.average <= 0) return null;
  const over = Math.round((p.ratio - 1) * 100);
  if (Math.abs(p.ratio - 1) < 0.05) return 'In linea';
  return `${over > 0 ? '+' : '−'}${Math.abs(over)}% sul ritmo`;
}

/** Delta di una serie giornaliera {date, liquidity}: ultimo − primo, con giorni realmente coperti. */
export function seriesDelta(series: Array<{ date: string; value: number }>) {
  if (series.length < 2) return null;
  const a = series[0], b = series[series.length - 1];
  const days = Math.round((new Date(b.date).getTime() - new Date(a.date).getTime()) / 864e5);
  return { delta: b.value - a.value, days, pct: a.value > 0 ? (b.value - a.value) / a.value : null };
}

/** Sostituisce/aggiunge il punto di oggi con il valore live, così grafico e numero in alto coincidono. */
export function withLivePoint<T extends { date: string }>(series: T[], make: (date: string) => T, today = isoDay(new Date())): T[] {
  const rest = series.filter(p => p.date < today);
  return [...rest, make(today)];
}

/** Prestito da riavere = capitale − rimborsi (mai negativo). */
export const loanDue = (amount: number, repaid?: number | null) => Math.max(0, amount - (repaid ?? 0));

/** P/L di una posizione: valore = quantità × prezzo (o costo se manca il prezzo); % sul costo. */
export function holdingPnl(quantity: number, costBasis: number, price: number | null) {
  const value = price == null ? costBasis : quantity * price;
  return { value, pnl: value - costBasis, pnlPct: costBasis > 0 ? (value - costBasis) / costBasis : null, avgCost: quantity > 0 ? costBasis / quantity : null };
}
