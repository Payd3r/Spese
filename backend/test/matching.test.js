import test from 'node:test';
import assert from 'node:assert/strict';
import { pickManualCandidate, findSplitCombination, assignPairs } from '../src/services/enableBanking/matching.js';

const bank = { transactionDate: '2026-12-13', title: 'From Mattia N', note: null };

test('equal manual repayments are never ambiguous: closest date wins', () => {
  const picked = pickManualCandidate([
    { id: 1, amount: 2.5, transaction_date: '2026-12-10', title: 'gero' },
    { id: 2, amount: 2.5, transaction_date: '2026-12-13', title: 'gero' },
  ], bank);
  assert.equal(picked.id, 2);
});

test('title similarity breaks date ties', () => {
  const picked = pickManualCandidate([
    { id: 1, amount: 9, transaction_date: '2026-12-12', title: 'pizza' },
    { id: 2, amount: 9, transaction_date: '2026-12-14', title: 'mattia nespoli' },
  ], bank);
  assert.equal(picked.id, 2);
});

test('one transfer settling several split entries', () => {
  const combo = findSplitCombination([
    { id: 1, amount: 8, transaction_date: '2026-11-15', title: 'nespo' },
    { id: 2, amount: 4, transaction_date: '2026-11-15', title: 'nespo' },
    { id: 3, amount: 5, transaction_date: '2026-11-14', title: 'x' },
  ], 12, { transactionDate: '2026-11-15' });
  assert.deepEqual(combo.map((c) => c.id).sort(), [1, 2]);
  assert.equal(findSplitCombination([{ id: 3, amount: 5, transaction_date: '2026-11-14' }], 12, { transactionDate: '2026-11-15' }), null);
});

test('assignment pairs equal PayPal payments with their own card charge', () => {
  // paypal 1 (11-30) / 2 (12-03); cards 10 (12-02) / 11 (12-07)
  const edges = [
    { a: 1, b: 10, cost: 2 }, { a: 1, b: 11, cost: 7 },
    { a: 2, b: 10, cost: 1 }, { a: 2, b: 11, cost: 4 },
  ];
  const { pairs } = assignPairs(edges);
  const map = Object.fromEntries(pairs.map((p) => [p.a, p.b]));
  assert.deepEqual(map, { 1: 10, 2: 11 });
});

test('maximises the number of pairs before the cost', () => {
  const { pairs, unmatchedA } = assignPairs([{ a: 1, b: 10, cost: 0 }, { a: 2, b: 10, cost: 5 }, { a: 2, b: 11, cost: 9 }]);
  assert.equal(pairs.length, 2);
  assert.equal(unmatchedA.size, 0);
});
