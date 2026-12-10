/**
 * Metriche: definizioni uniche usate da Oggi, Analisi e Patrimonio.
 * Funzioni pure (testabili senza DB) + il filtro SQL di esclusione condiviso.
 *
 * Esclusioni (ovunque uguali): giroconti ("Trasferimento"), prestiti e rimborsi
 * ("Prestito", "Restituzione prestito") e categorie con exclude_from_totals.
 */
export const COUNTED_SQL = `COALESCE(c.exclude_from_totals,false)=false AND c.name NOT IN ('Trasferimento','Prestito','Restituzione prestito')`;

export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Tasso di risparmio = (entrate - spese) / entrate. null se non ci sono entrate. Rapporto (0.25 = 25%). */
export function savingsRatio(income, expense) {
  return income > 0 ? (income - expense) / income : null;
}

/** Soglie del semaforo di ritmo di spesa (ratio = spesa corrente / media storica alla stessa data). */
export function paceStatus(ratio) {
  if (ratio == null || !Number.isFinite(ratio)) return 'unknown';
  return ratio <= 1 ? 'green' : ratio <= 1.15 ? 'yellow' : 'red';
}

/** Media storica: solo i mesi con spesa > 0. avg = 0 e ratio = null se non ci sono dati. */
export function paceRatio(current, past) {
  const usable = past.filter((v) => v > 0);
  const average = usable.length ? usable.reduce((s, v) => s + v, 0) / usable.length : 0;
  return { average, monthsUsed: usable.length, ratio: average > 0 ? current / average : null };
}

/** Giorno clampato alla lunghezza del mese (31 in febbraio -> 28/29). */
export function clampDay(year, month0, day) {
  return Math.min(day, new Date(year, month0 + 1, 0).getDate());
}

/**
 * Intervallo di calendario [start, end] (date locali, estremi inclusi) fino a oggi:
 * day = oggi, week = da lunedi', month = dal 1, year = dal 1 gennaio.
 */
export function calendarRange(period, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = today;
  if (period === 'week') start = addDays(today, -((today.getDay() + 6) % 7));
  else if (period === 'month') start = new Date(today.getFullYear(), today.getMonth(), 1);
  else if (period === 'year') start = new Date(today.getFullYear(), 0, 1);
  return { start: isoDate(start), end: isoDate(today) };
}

/** Prestito da riavere = capitale - rimborsi (mai negativo). */
export const loanDue = (amount, repaid) => Math.max(0, Number(amount) - Number(repaid || 0));

/**
 * Aggrega righe di movimento gia' filtrate (COUNTED) in un riepilogo in valuta base.
 * rows: {id,type,amount,date(Date|string),currency,categoryId,categoryName,categoryIcon,categoryColor,title,tags[]}
 * rates: { [currency]: fattore verso valuta base }
 */
export function summarize(rows, { start, end, monthlyFrom, rates, base }) {
  const rate = (c) => (c === base || !c ? 1 : rates[c] ?? 1);
  const inRange = (k) => k >= start && k <= end;
  let income = 0, expense = 0;
  const cats = new Map(), merchants = new Map(), tags = new Map(), daily = new Map(), monthly = new Map();

  // mesi vuoti inclusi, cosi' i grafici hanno sempre tutte le barre
  const mf = monthlyFrom || start;
  const [my, mm] = mf.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  for (let y = my, m = mm; y < ey || (y === ey && m <= em); m === 12 ? (y++, m = 1) : m++) {
    monthly.set(`${y}-${pad(m)}`, { key: `${y}-${pad(m)}`, income: 0, expense: 0 });
  }

  for (const t of rows) {
    const d = t.date instanceof Date ? t.date : new Date(t.date);
    const day = isoDate(d);
    const v = Number(t.amount) * rate(t.currency);
    const b = monthly.get(day.slice(0, 7));
    if (b && day >= mf && day <= end) b[t.type === 'income' ? 'income' : 'expense'] += v;
    if (!inRange(day)) continue;
    if (t.type === 'income') { income += v; continue; }
    expense += v;
    const c = cats.get(t.categoryId) ?? { id: t.categoryId, name: t.categoryName ?? 'Senza categoria', icon: t.categoryIcon, color: t.categoryColor, amount: 0 };
    c.amount += v; cats.set(t.categoryId, c);
    daily.set(day, (daily.get(day) ?? 0) + v);
    const mk = String(t.title ?? '').trim().toLowerCase();
    if (mk) { const e = merchants.get(mk) ?? { name: String(t.title).trim(), amount: 0, count: 0 }; e.amount += v; e.count++; merchants.set(mk, e); }
    for (const g of t.tags ?? []) { const e = tags.get(g) ?? { name: g, amount: 0, count: 0 }; e.amount += v; e.count++; tags.set(g, e); }
  }
  const top = (m, n) => [...m.values()].sort((a, b) => b.amount - a.amount).slice(0, n).map((e) => ({ ...e, amount: r2(e.amount) }));
  const categories = [...cats.values()].sort((a, b) => b.amount - a.amount)
    .map((c) => ({ ...c, share: expense > 0 ? c.amount / expense : 0, amount: r2(c.amount) }));
  const ratio = savingsRatio(income, expense);
  return {
    totals: { income: r2(income), expense: r2(expense), net: r2(income - expense), savingsRate: ratio == null ? null : Math.round(ratio * 10000) / 10000 },
    categories,
    monthly: [...monthly.values()].map((b) => ({ ...b, income: r2(b.income), expense: r2(b.expense) })),
    daily: [...daily.entries()].sort().map(([date, amount]) => ({ date, amount: r2(amount) })),
    merchants: top(merchants, 5),
    tags: top(tags, 5),
  };
}

/**
 * Serie giornaliera della liquidita' (saldo a fine giornata) ricostruita dai movimenti.
 * current: { [currency]: saldo attuale }, flows: [{ date:'YYYY-MM-DD', currency, net }] (net = entrate - uscite),
 * rates: fattore verso valuta base. Ritorna `days + 1` punti (il primo = saldo di fine giornata di `days` giorni fa), l'ultimo e' oggi.
 */
export function liquiditySeries(current, flows, { days, today, rates = {}, base }) {
  const rate = (c) => (c === base ? 1 : rates[c] ?? 1);
  const bal = { ...current };
  const byDay = new Map();
  for (const f of flows) { const k = `${f.date}|${f.currency}`; byDay.set(k, (byDay.get(k) ?? 0) + Number(f.net)); }
  const out = [];
  const t = new Date(`${today}T00:00:00`);
  for (let i = 0; i <= days; i++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - i);
    const key = isoDate(d);
    out.push({ date: key, liquidity: r2(Object.entries(bal).reduce((s, [c, v]) => s + v * rate(c), 0)) });
    for (const c of Object.keys(bal)) bal[c] -= byDay.get(`${key}|${c}`) ?? 0; // saldo a fine giorno precedente
  }
  return out.reverse();
}
