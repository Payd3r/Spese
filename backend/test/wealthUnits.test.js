import test from 'node:test';
import assert from 'node:assert/strict';
import { signKraken, extractEquityUsd } from '../src/services/investments/krakenClient.js';
import { merchantKey, normalizeTagName } from '../src/services/ai/enrichmentWorker.js';

test('firma Kraken: vettore noto stabile e senza prefisso /derivatives', () => {
  const secret = Buffer.from('secret').toString('base64');
  const a = signKraken(secret, '/derivatives/api/v3/accounts', '123');
  const b = signKraken(secret, '/api/v3/accounts', '123');
  assert.equal(a, b);
  assert.notEqual(a, signKraken(secret, '/api/v3/accounts', '124'));
});

test('equity Kraken: somma flex + cash + margin', () => {
  const { equityUsd } = extractEquityUsd({ accounts: {
    flex: { type: 'multiCollateralMarginAccount', portfolioValue: 100.5 },
    cash: { type: 'cashAccount', balances: { usd: 10 } },
    fi_xbtusd: { type: 'marginAccount', balances: { usd: 5 }, auxiliary: { pnl: -1 } },
  } });
  assert.equal(equityUsd, 114.5);
});

test('chiave esercente: ignora numeri, simboli e maiuscole', () => {
  assert.equal(merchantKey('PAYPAL *WIENERLINIE WI 17909125 AT'), merchantKey('paypal wienerlinie wi 99999999 at'));
  assert.equal(normalizeTagName('  #Abbonamento '), 'abbonamento');
});
