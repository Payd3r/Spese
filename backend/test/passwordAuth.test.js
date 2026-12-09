import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLoginLimiter, hasPasswordSet, hashPassword, verifyPassword,
} from '../src/services/passwordAuth.js';
import { toCsv } from '../src/controllers/appController.js';

test('hasPasswordSet: placeholder passkey_user = nessuna password', () => {
  assert.equal(hasPasswordSet('passkey_user'), false);
  assert.equal(hasPasswordSet(null), false);
  assert.equal(hasPasswordSet('$2a$12$abc'), true);
});

test('hash/verify password: corretta ok, errata e placeholder rifiutate', async () => {
  const h = await hashPassword('correct horse');
  assert.equal(await verifyPassword('correct horse', h), true);
  assert.equal(await verifyPassword('wrong', h), false);
  assert.equal(await verifyPassword('passkey_user', 'passkey_user'), false);
  assert.equal(await verifyPassword('x', null), false);
});

test('limiter: 5 errori -> blocco con retryAfter, reset e scadenza finestra', () => {
  let t = 1000;
  const l = createLoginLimiter({ max: 5, windowMs: 900000, now: () => t });
  for (let i = 0; i < 5; i++) { assert.equal(l.check('k'), 0); l.fail('k'); }
  const wait = l.check('k');
  assert.ok(wait > 0 && wait <= 900);
  assert.equal(l.check('other'), 0);
  t += 900001;
  assert.equal(l.check('k'), 0);
  for (let i = 0; i < 5; i++) l.fail('k');
  l.reset('k');
  assert.equal(l.check('k'), 0);
});

test('csv: escape virgolette, virgole e formula injection', () => {
  const out = toCsv([{ a: 'x,"y"', b: '=SUM(1)', c: -5.5, d: null }], ['a', 'b', 'c', 'd']);
  assert.equal(out, 'a,b,c,d\n"x,""y""",\'=SUM(1),-5.5,');
});
