import test from 'node:test';
import assert from 'node:assert/strict';
import { periodBounds, rangeLabel, pctChange, savingsRate, paceCopy, seriesDelta, withLivePoint, loanDue, holdingPnl } from './calc.ts';

const now = new Date(2026, 11, 10); // gio 10 dic 2026

test('intervalli di calendario con etichetta esplicita', () => {
  assert.deepEqual(periodBounds('day', now), { start: '2026-12-10', end: '2026-12-10', label: '10 dic' });
  assert.deepEqual(periodBounds('week', now), { start: '2026-12-07', end: '2026-12-10', label: '7–10 dic' });
  assert.deepEqual(periodBounds('month', now), { start: '2026-12-01', end: '2026-12-10', label: '1–10 dic' });
  assert.deepEqual(periodBounds('year', now), { start: '2026-01-01', end: '2026-12-10', label: '1 gen – 10 dic 2026' });
  assert.equal(periodBounds('week', new Date(2026, 11, 2)).label, '30 nov – 2 dic'); // settimana a cavallo di mese
  assert.equal(rangeLabel(new Date(2025, 11, 30), new Date(2026, 0, 2)), '30 dic 2025 – 2 gen 2026');
});

test('variazione e tasso di risparmio: mai NaN/Infinity', () => {
  assert.equal(pctChange(150, 100), 0.5);
  assert.equal(pctChange(150, 0), null);
  assert.equal(pctChange(150, undefined), null);
  assert.equal(savingsRate(2000, 1500), 0.25);
  assert.equal(savingsRate(0, 100), null);
  assert.equal(savingsRate(1000, 1500), -0.5);
});

test('ritmo di spesa: 134% = 34% sopra la media, nessun dato = messaggio', () => {
  assert.equal(paceCopy({ day: 10, current: 341.85, average: 255.87, ratio: 1.34, monthsUsed: 6 }).headline, '34% sopra la media');
  assert.equal(paceCopy({ day: 10, current: 100, average: 100, ratio: 1.02, monthsUsed: 3 }).headline, 'In linea con la media');
  assert.equal(paceCopy({ day: 10, current: 50, average: 100, ratio: 0.5, monthsUsed: 3 }).headline, '50% sotto la media');
  assert.equal(paceCopy({ day: 10, current: 50, average: 0, ratio: null, monthsUsed: 0 }).headline, 'Dati insufficienti');
});

test('delta serie: giorni reali coperti, pct null se base <= 0', () => {
  const d = seriesDelta([{ date: '2026-11-10', value: 100 }, { date: '2026-12-10', value: 150 }]);
  assert.deepEqual(d, { delta: 50, days: 30, pct: 0.5 });
  assert.equal(seriesDelta([{ date: '2026-11-10', value: 0 }, { date: '2026-12-10', value: 5 }])!.pct, null);
  assert.equal(seriesDelta([{ date: '2026-12-10', value: 1 }]), null);
});

test('punto live sostituisce lo snapshot di oggi', () => {
  const s = withLivePoint([{ date: '2026-12-09', v: 1 }, { date: '2026-12-10', v: 2 }], (date) => ({ date, v: 9 }), '2026-12-10');
  assert.deepEqual(s, [{ date: '2026-12-09', v: 1 }, { date: '2026-12-10', v: 9 }]);
});

test('prestiti e P/L holdings', () => {
  assert.equal(loanDue(1700, 600), 1100);
  assert.equal(loanDue(10, 12), 0);
  const h = holdingPnl(28, 2099.14, 128.36);
  assert.equal(Math.round(h.value * 100) / 100, 3594.08);
  assert.equal(Math.round((h.pnlPct ?? 0) * 1000) / 1000, 0.712);
  assert.equal(Math.round((h.avgCost ?? 0) * 100) / 100, 74.97);
  assert.deepEqual(holdingPnl(0, 0, null), { value: 0, pnl: 0, pnlPct: null, avgCost: null });
});
