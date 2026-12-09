import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from '../config/database.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
let pkgVersion = '0.0.0';
try { pkgVersion = JSON.parse(fs.readFileSync(path.resolve(dir, '../../package.json'), 'utf8')).version; } catch { /* ignore */ }
const STARTED_AT = new Date().toISOString();

// GET /api/app/info (public)
export const appInfo = (req, res) => {
  res.json({
    version: process.env.APP_VERSION || pkgVersion,
    buildTime: process.env.BUILD_TIME || STARTED_AT,
    commit: process.env.GIT_COMMIT || process.env.COMMIT_SHA || null,
  });
};

const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`; // spreadsheet formula guard
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (rows, cols) =>
  [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');

// GET /api/export?format=json|csv
export const exportData = async (req, res, next) => {
  try {
    const format = String(req.query.format || 'json').toLowerCase();
    if (!['json', 'csv'].includes(format)) return res.status(400).json({ error: 'format deve essere json o csv' });
    const uid = req.user.id;
    const tx = (await pool.query(
      `SELECT t.id, t.transaction_date, t.type, t.amount, t.original_amount, t.original_currency,
              t.title, t.note, t.account_id, a.name AS account, t.category_id, c.name AS category,
              t.created_at, t.updated_at
       FROM transactions t
       LEFT JOIN accounts a ON a.id = t.account_id
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = $1 ORDER BY t.transaction_date DESC, t.id DESC`, [uid])).rows;
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'csv') {
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="tracking-spese-${stamp}.csv"`);
      return res.send('﻿' + toCsv(tx, ['id', 'transaction_date', 'type', 'amount', 'original_amount',
        'original_currency', 'title', 'note', 'account', 'category', 'account_id', 'category_id', 'created_at', 'updated_at']));
    }
    const accounts = (await pool.query('SELECT * FROM accounts WHERE user_id = $1 ORDER BY id', [uid])).rows;
    const categories = (await pool.query('SELECT * FROM categories WHERE user_id = $1 OR user_id IS NULL ORDER BY id', [uid])).rows;
    res.set('Content-Disposition', `attachment; filename="tracking-spese-${stamp}.json"`);
    res.json({ exportedAt: new Date().toISOString(), accounts, categories, transactions: tx });
  } catch (error) { next(error); }
};
