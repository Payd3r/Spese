import pool from '../config/database.js';

export async function getSettings(userId, client = pool) {
  const { rows } = await client.query('SELECT key, value FROM app_settings WHERE user_id = $1', [userId]);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function setSetting(userId, key, value) {
  await pool.query(
    `INSERT INTO app_settings (user_id, key, value) VALUES ($1,$2,$3)
     ON CONFLICT (user_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [userId, key, String(value)]
  );
}

export async function getAllUserIds() {
  const { rows } = await pool.query('SELECT id FROM users');
  return rows.map((r) => r.id);
}
