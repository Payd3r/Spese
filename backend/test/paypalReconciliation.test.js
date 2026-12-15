import test from 'node:test';
import assert from 'node:assert/strict';
import { findPayPalPairs } from '../src/services/enableBanking/paypalReconciliation.js';
const payment = { id: 1, account_name: 'PayPal', source: 'banking', type: 'expense', amount: '1.49', currency: 'EUR', title: 'MuseScore', transaction_date: '2026-10-13', user_id: 'user' };
const card = { ...payment, id: 2, account_name: 'Revolut', title: 'Paypal *musescore', transaction_date: '2026-10-16' };

test('matches PayPal to a funding card, even with delayed booking and formatted merchant', () => {
  assert.equal(findPayPalPairs([payment, card]).pairs.length, 1);
  assert.equal(findPayPalPairs([card, payment]).pairs.length, 1);
  assert.equal(findPayPalPairs([payment, { ...card, account_name: 'Fineco', title: 'PAGAMENTO PAYPAL *MUSESCORE Carta N. *** Data operazione 13/10/26' }]).pairs.length, 1);
  assert.equal(findPayPalPairs([
    { ...payment, id: 10, amount: 25.20, title: 'Wiener Linien GmbH & Co KG', transaction_date: '2026-11-30' },
    { ...card, id: 11, account_name: 'Fineco', amount: 25.20, title: 'PAYPAL *WIENERLINIE WI 17909125 AT', transaction_date: '2026-12-02' },
  ]).pairs.length, 1);
  assert.equal(findPayPalPairs([
    { ...payment, id: 12, amount: 2.30, title: 'ÖBB-Personenverkehr AG', transaction_date: '2026-11-30' },
    { ...card, id: 13, account_name: 'Fineco', amount: 2.30, title: 'PAYPAL *OEBB PV AG OEB 4029357733 A', transaction_date: '2026-12-02' },
  ]).pairs.length, 1);
  assert.equal(findPayPalPairs([
    { ...payment, title: 'Parkos' },
    { ...card, title: 'Paypal *parkos Parkos B.v' },
  ]).pairs.length, 1);
  const booking = findPayPalPairs([
    { ...payment, id: 20, amount: '97.67', title: 'Booking.com BV', transaction_date: '2026-11-15' },
    { ...card, id: 21, amount: '65.57', title: 'Paypal *bookingcomb Booki', transaction_date: '2026-11-15' },
  ]);
  assert.equal(booking.pairs.length, 1);
  assert.equal(booking.pairs[0].paypal.amount, '97.67');
  assert.equal(booking.pairs[0].card.amount, '65.57');
});

test('equal amounts alone never merge unrelated payments', () => {
  for (const changed of [
    { title: 'Supermarket' }, { title: 'Paypal *musescoreother', amount: '1.50' },
    { title: 'Paypal *musescore', amount: '1.50' },
    { amount: '1.46' }, { currency: 'USD' }, { user_id: 'other-user' },
    { transaction_date: '2026-10-21' }, { type: 'income' }, { has_paypal_source: true },
  ]) assert.equal(findPayPalPairs([payment, { ...card, ...changed }]).pairs.length, 0, JSON.stringify(changed));
  assert.equal(findPayPalPairs([{ ...payment, source: 'manual' }, card]).pairs.length, 0);
});

test('equal charges are paired one-to-one by closest date, never collapsed', () => {
  const twoCards = findPayPalPairs([payment, { ...card, transaction_date: '2026-10-17' }, { ...card, id: 3, account_name: 'Fineco', transaction_date: '2026-10-14' }]);
  assert.equal(twoCards.pairs.length, 1);
  assert.equal(twoCards.pairs[0].card.id, 3);
  const twoPayments = findPayPalPairs([payment, { ...payment, id: 4, transaction_date: '2026-10-15' }, card]);
  assert.equal(twoPayments.pairs.length, 1);
  assert.equal(twoPayments.pairs[0].paypal.id, 4);
  assert.equal(twoPayments.ambiguous.length, 1);
});

test('recurring identical PayPal charges pair with the matching card booking', () => {
  const o = { ...payment, amount: 2.3, title: 'ÖBB-Personenverkehr AG' };
  const c = { ...card, account_name: 'Fineco', amount: 2.3, title: 'PAYPAL *OEBB PV AG OEB 4029357733 AT' };
  const { pairs } = findPayPalPairs([
    { ...o, id: 1395, transaction_date: '2026-11-30' }, { ...o, id: 1407, transaction_date: '2026-12-03' },
    { ...c, id: 1399, transaction_date: '2026-12-02' }, { ...c, id: 1420, transaction_date: '2026-12-07' },
  ]);
  assert.deepEqual(Object.fromEntries(pairs.map(p => [p.paypal.id, p.card.id])), { 1395: 1399, 1407: 1420 });
});

test('brand vs legal entity: exact amount on a PayPal-marked card row pairs', () => {
  const r = findPayPalPairs([
    { ...payment, id: 5, amount: 19.89, title: 'Delivery Hero Payments Single Member Societe Anonyme', transaction_date: '2026-12-02' },
    { ...card, id: 6, account_name: 'Fineco', amount: 19.89, title: 'PAYPAL *FOODORA AT 6943480622 AT Carta N', transaction_date: '2026-12-07' },
  ]);
  assert.equal(r.pairs.length, 1);
  // A card row not mentioning PayPal is never matched on amount alone.
  assert.equal(findPayPalPairs([
    { ...payment, id: 5, amount: 19.89, title: 'Delivery Hero' },
    { ...card, id: 6, amount: 19.89, title: 'Foodora', transaction_date: '2026-10-14' },
  ]).pairs.length, 0);
});

test('already split purchases are not matched again', () => {
  assert.equal(findPayPalPairs([{ ...payment, paypal_reduced: true }, card]).pairs.length, 0);
  assert.equal(findPayPalPairs([payment, { ...card, paypal_funded: true }]).pairs.length, 0);
});
