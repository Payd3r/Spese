import test from 'node:test';
import assert from 'node:assert/strict';
import {
  savingsRatio, paceStatus, paceRatio, clampDay, calendarRange, loanDue, summarize, liquiditySeries,
} from '../src/services/metrics.js';

test('tasso di risparmio: (entrate - spese) / entrate, null senza entrate', () => {
  assert.equal(savingsRatio(1000, 750), 0.25);
  assert.equal(savingsRatio(1000, 1200), -0.2);
  assert.equal(savingsRatio(0, 50), null);
});

test('ritmo di spesa: media solo sui mesi con spesa, ratio null senza storico', () => {
  assert.deepEqual(paceRatio(150, [100, 0, 100, 0, 0, 0]), { average: 100, monthsUsed: 2, ratio: 1.5 });
  assert.equal(paceRatio(50, [0, 0, 0, 0, 0, 0]).ratio, null);
  assert.equal(paceStatus(null), 'unknown');
  assert.equal(paceStatus(1), 'green');
  assert.equal(paceStatus(1.1), 'yellow');
  assert.equal(paceStatus(1.57), 'red');
});

test('giorno clampato alla lunghezza del mese', () => {
  assert.equal(clampDay(2026, 1, 31), 28);
  assert.equal(clampDay(2028, 1, 31), 29);
  assert.equal(clampDay(2026, 0, 10), 10);
});

test('intervalli di calendario: settimana da lunedi, mese dal 1, anno dal 1 gennaio', () => {
  const now = new Date(2026, 11, 10); // gio 10 dic 2026
  assert.deepEqual(calendarRange('day', now), { start: '2026-12-10', end: '2026-12-10' });
  assert.deepEqual(calendarRange('week', now), { start: '2026-12-07', end: '2026-12-10' });
  assert.deepEqual(calendarRange('month', now), { start: '2026-12-01', end: '2026-12-10' });
  assert.deepEqual(calendarRange('year', now), { start: '2026-01-01', end: '2026-12-10' });
  assert.deepEqual(calendarRange('week', new Date(2026, 11, 13)), { start: '2026-12-07', end: '2026-12-13' }); // domenica
});

test('prestito da riavere = capitale - rimborsi, mai negativo', () => {
  assert.equal(loanDue(1700, 600), 1100);
  assert.equal(loanDue(86.2, 88), 0);
  assert.equal(loanDue(50, null), 50);
});

const rows = [
  { type: 'income', amount: 2000, date: '2026-12-01T09:00:00', currency: 'EUR', title: 'Stipendio', categoryId: 1 },
  { type: 'expense', amount: 100, date: '2026-12-10T23:30:00', currency: 'EUR', title: 'Pizza', categoryId: 2, categoryName: 'Ristorante', tags: ['cena'] },
  { type: 'expense', amount: 100, date: '2026-12-02T12:00:00', currency: 'USD', title: 'pizza ', categoryId: 2, categoryName: 'Ristorante' },
  { type: 'expense', amount: 40, date: '2026-11-30T23:59:00', currency: 'EUR', title: 'Altro', categoryId: 3, categoryName: 'Casa' },
];

test('summarize: valute convertite, ultimo giorno incluso, mese precedente nelle barre', () => {
  const s = summarize(rows, { start: '2026-12-01', end: '2026-12-10', monthlyFrom: '2026-11-01', rates: { USD: 0.9 }, base: 'EUR' });
  assert.equal(s.totals.income, 2000);
  assert.equal(s.totals.expense, 190); // 100 + 100 USD * 0.9, novembre escluso
  assert.equal(s.totals.net, 1810);
  assert.equal(s.totals.savingsRate, 0.905);
  assert.equal(s.categories.length, 1);
  assert.equal(s.categories[0].share, 1);
  assert.deepEqual(s.monthly.map((m) => [m.key, m.income, m.expense]), [['2026-11', 0, 40], ['2026-12', 2000, 190]]);
  assert.equal(s.merchants[0].name, 'Pizza');
  assert.equal(s.merchants[0].count, 2);
  assert.equal(s.tags[0].name, 'cena');
  assert.equal(s.daily.length, 2);
});

test('summarize: nessun dato -> zeri e tasso null', () => {
  const s = summarize([], { start: '2026-12-01', end: '2026-12-10', rates: {}, base: 'EUR' });
  assert.equal(s.totals.savingsRate, null);
  assert.equal(s.totals.expense, 0);
  assert.deepEqual(s.categories, []);
});

test('serie liquidita: ricostruita all indietro dai flussi, multi-valuta', () => {
  const s = liquiditySeries({ EUR: 1000, USD: 100 }, [
    { date: '2026-12-10', currency: 'EUR', net: -50 },
    { date: '2026-12-09', currency: 'EUR', net: 200 },
    { date: '2026-12-09', currency: 'USD', net: 100 },
  ], { days: 2, today: '2026-12-10', rates: { USD: 0.5 }, base: 'EUR' });
  assert.deepEqual(s, [
    { date: '2026-12-08', liquidity: 850 },   // EUR 850 + USD 0
    { date: '2026-12-09', liquidity: 1100 },  // EUR 1050 + USD 100*0.5
    { date: '2026-12-10', liquidity: 1050 },  // EUR 1000 + USD 100*0.5
  ]);
});
