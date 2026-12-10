import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryRows, monthBuckets, dayHeatmap, periodRange } from './model.ts';

const now = new Date(2026, 11, 10);

test('periodRange: mese, trimestre, anno di calendario', () => {
  assert.deepEqual([periodRange('month', 0, now).startStr, periodRange('month', 0, now).endStr], ['2026-12-01', '2026-12-31']);
  assert.deepEqual([periodRange('month', -1, now).startStr, periodRange('month', -1, now).endStr], ['2026-11-01', '2026-11-30']);
  assert.deepEqual([periodRange('quarter', 0, now).startStr, periodRange('quarter', 0, now).endStr], ['2026-10-01', '2026-12-31']);
  assert.equal(periodRange('year', 0, now).endStr, '2026-12-31');
});

test('categorie: delta null senza periodo precedente (mai Infinity), ordinate per importo', () => {
  const rows = categoryRows(
    [{ id: 1, name: 'A', amount: 50, share: 0.25 }, { id: 2, name: 'B', amount: 150, share: 0.75 }],
    [{ id: 1, name: 'A', amount: 100, share: 1 }]);
  assert.deepEqual(rows.map((r) => [r.id, r.delta]), [[2, null], [1, -0.5]]);
});

test('barre mensili: 6 mesi che terminano nel mese, mesi vuoti = 0', () => {
  const b = monthBuckets([{ key: '2026-12', income: 10, expense: 5 }, { key: '2026-09', income: 0, expense: 7 }], 'month', periodRange('month', 0, now));
  assert.deepEqual(b.map((x) => x.label), ['lug', 'ago', 'set', 'ott', 'nov', 'dic']);
  assert.deepEqual(b.map((x) => x.expense), [0, 0, 7, 0, 0, 5]);
  assert.equal(monthBuckets([], 'year', periodRange('year', 0, now)).length, 12);
});

test('heatmap: lunedì per primo, futuro = null, giorni attivi contati', () => {
  const h = dayHeatmap([{ date: '2026-12-02', amount: 5 }, { date: '2026-12-09', amount: 0 }], periodRange('month', 0, now), '2026-12-10');
  assert.equal(h.values.length % 7, 0);
  assert.equal(h.values[2], 5); // 1 dic 2026 = martedì: 1 cella di padding, poi 1 dic = indice 1, 2 dic = indice 2
  assert.equal(h.values[1 + 10], null); // 11 dic = futuro
  assert.equal(h.active, 1);
});
