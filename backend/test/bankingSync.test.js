import test from 'node:test';
import assert from 'node:assert/strict';
import pool from '../src/config/database.js';
import { syncBankingTransactions } from '../src/services/enableBanking/syncService.js';

// Exercise the reconciliation with an in-memory database double; no bank requests.
test('recovers late bookings, links manual expenses and remains idempotent', async () => {
  const originalConnect = pool.connect;
  const stored = new Map();
  // Manual entries by amount; two equal ones must not block the import.
  const manualByAmount = { '16.00': [{ id: 'manual-16' }], '17.00': [{ id: 'a' }, { id: 'b' }] };
  let released = 0;
  const client = {
    release() { released++; },
    async query(sql, args = []) {
      if (sql.includes('pg_try_advisory_lock')) return { rows: [{ locked: true }] };
      if (sql.includes('SELECT bs.*')) return { rows: [{ id: 1, user_id: 'user', account_uid: 'account', local_account_id: 8, aspsp_name: 'Revolut' }] };
      if (sql.includes('FROM categories')) return { rows: [{ id: 1, type: 'income' }, { id: 2, type: 'expense' }] };
      if (sql.includes('SELECT id FROM transactions') && sql.includes('banking_entry_reference = $3')) {
        return { rows: stored.has(args[2]) ? [stored.get(args[2])] : [] };
      }
      if (sql.includes('banking_ignored_entries')) return { rows: [] };
      if (sql.includes('AND t.amount = $4')) return { rows: manualByAmount[args[3]] || [] };
      if (sql.includes('UPDATE transactions SET') && sql.includes('banking_entry_reference = $2')) {
        const list = Object.values(manualByAmount).find((l) => l.some((r) => r.id === args[0]));
        const row = list.splice(list.findIndex((r) => r.id === args[0]), 1)[0];
        stored.set(args[1], row);
      }
      if (sql.includes('INSERT INTO transactions')) {
        const row = { id: `bank-${stored.size}`, amount: args[3], transaction_date: args[9] };
        stored.set(args[10], row);
        return { rows: [row] };
      }
      return { rows: [] };
    },
  };
  pool.connect = async () => client;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  const yesterday = new Date(`${today}T00:00:00Z`); yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const date = yesterday.toISOString().slice(0, 10);
  const raw = (ref, amount) => ({ entry_reference: ref, booking_date: date, transaction_amount: { amount }, credit_debit_indicator: 'DBIT', remittance_information: ['Test expense'] });
  const fetchTransactions = async () => [raw('late', '150'), raw('manual', '16'), raw(null, '2'), raw(null, '2'), raw('zero', '0'), raw('ambiguous', '17')];
  try {
    const first = await syncBankingTransactions({ fetchTransactions, sendPush: false });
    assert.equal(first.created, 3);
    assert.equal(first.linked, 2);
    assert.equal(first.skipped, 1);
    assert.deepEqual(first.errors, []);
    assert.equal(first.createdTransactions[0].transaction_date, date);
    const second = await syncBankingTransactions({ fetchTransactions, sendPush: false });
    assert.equal(second.created, 0);
    assert.equal(second.linked, 0);
    assert.equal(second.skipped, 6);
    assert.equal(stored.size, 5);
    assert.equal(released, 2);
  } finally { pool.connect = originalConnect; }
});

test('a concurrent sync does not fetch or write transactions', async () => {
  const originalConnect = pool.connect;
  let released = false;
  pool.connect = async () => ({ query: async () => ({ rows: [{ locked: false }] }), release() { released = true; } });
  try {
    const result = await syncBankingTransactions({ fetchTransactions: () => { throw new Error('must not fetch'); } });
    assert.equal(result.reason, 'already_running');
    assert.equal(released, true);
  } finally { pool.connect = originalConnect; }
});
