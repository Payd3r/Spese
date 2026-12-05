import { createHash, createHmac } from 'node:crypto';
import axios from 'axios';

const BASE = 'https://futures.kraken.com';

/** Firma Kraken Futures: base64(HMAC-SHA512(base64dec(secret), SHA256(postData + nonce + path))) */
export function signKraken(secret, path, nonce, postData = '') {
  const endpoint = path.replace(/^\/derivatives/, '');
  const hash = createHash('sha256').update(postData + nonce + endpoint).digest();
  return createHmac('sha512', Buffer.from(secret, 'base64')).update(hash).digest('base64');
}

export function isKrakenConfigured() {
  return Boolean(process.env.PUBLIC_KEY_KRAKEN && process.env.PRIVATE_KEY_KRAKEN);
}

export async function fetchKrakenAccounts() {
  if (!isKrakenConfigured()) throw new Error('Chiavi Kraken non configurate');
  const path = '/derivatives/api/v3/accounts';
  const nonce = String(Date.now());
  const res = await axios.get(BASE + path, {
    timeout: 10000,
    headers: {
      APIKey: process.env.PUBLIC_KEY_KRAKEN,
      Nonce: nonce,
      Authent: signKraken(process.env.PRIVATE_KEY_KRAKEN, path, nonce),
    },
  });
  if (res.data?.result !== 'success') throw new Error(`Kraken: ${res.data?.error || 'risposta non valida'}`);
  return res.data;
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * Equity totale in USD = saldo + PnL non realizzato.
 * flex: portfolioValue (già comprensivo del PnL); cash: balances USD; fi_*: balances + auxiliary.pnl.
 */
export function extractEquityUsd(data) {
  const accounts = data.accounts || {};
  const parts = {};
  let total = 0;
  for (const [name, acc] of Object.entries(accounts)) {
    let usd = 0;
    if (acc.type === 'multiCollateralMarginAccount') {
      usd = num(acc.portfolioValue ?? acc.balanceValue);
    } else if (acc.type === 'cashAccount') {
      usd = num(acc.balances?.usd ?? acc.balances?.USD);
    } else if (acc.type === 'marginAccount') {
      usd = num(acc.auxiliary?.pv ?? (num(acc.balances?.usd) + num(acc.auxiliary?.pnl)));
    }
    parts[name] = usd;
    total += usd;
  }
  return { equityUsd: total, parts };
}
