import pool from '../config/database.js';
import { ValidationError } from '../middleware/errorHandler.js';
import { getSingleUser, issueSession } from './authController.js';
import {
  MIN_PASSWORD_LENGTH, createLoginLimiter, hasPasswordSet, hashPassword, verifyPassword,
} from '../services/passwordAuth.js';

export const loginLimiter = createLoginLimiter();
const GENERIC_ERROR = 'Credenziali non valide';

// POST /api/auth/login { username|email, password }
export const loginWithPassword = async (req, res, next) => {
  try {
    const identifier = String(req.body?.username ?? req.body?.email ?? '').trim().toLowerCase();
    const password = req.body?.password;
    if (!identifier || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Username e password richiesti' });
    }
    const key = `${req.ip}|${identifier}`;
    const wait = loginLimiter.check(key);
    if (wait > 0) {
      res.set('Retry-After', String(wait));
      return res.status(429).json({ error: 'Troppi tentativi. Riprova più tardi.', retryAfter: wait });
    }

    const user = await getSingleUser();
    const row = (await pool.query('SELECT password_hash FROM users WHERE id = $1', [user.id])).rows[0];
    const email = String(user.email).toLowerCase();
    const idMatch = identifier === email || identifier === `${email}@gmail.com`;
    // always run bcrypt compare to keep timing uniform
    const passOk = await verifyPassword(password, row?.password_hash);
    if (!idMatch || !passOk) {
      loginLimiter.fail(key);
      return res.status(401).json({ error: GENERIC_ERROR });
    }
    loginLimiter.reset(key);
    res.json(await issueSession(user));
  } catch (error) {
    next(error);
  }
};

// PUT /api/auth/password { currentPassword?, newPassword }
export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new ValidationError(`La nuova password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri`);
    }
    const row = (await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id])).rows[0];
    if (hasPasswordSet(row?.password_hash)) {
      const key = `pw|${req.user.id}`;
      const wait = loginLimiter.check(key);
      if (wait > 0) {
        res.set('Retry-After', String(wait));
        return res.status(429).json({ error: 'Troppi tentativi. Riprova più tardi.', retryAfter: wait });
      }
      if (typeof currentPassword !== 'string' || !(await verifyPassword(currentPassword, row.password_hash))) {
        loginLimiter.fail(key);
        return res.status(401).json({ error: 'Password attuale non corretta' });
      }
      loginLimiter.reset(key);
    }
    await pool.query('UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [await hashPassword(newPassword), req.user.id]);
    res.json({ success: true, hasPassword: true });
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/sessions
export const listSessions = async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT id, token, created_at, expires_at FROM sessions
       WHERE user_id = $1 AND expires_at > NOW() ORDER BY created_at DESC`, [req.user.id]);
    res.json({
      sessions: r.rows.map((s) => ({
        id: s.id, createdAt: s.created_at, expiresAt: s.expires_at, current: s.token === req.token,
      })),
    });
  } catch (error) { next(error); }
};

// DELETE /api/auth/sessions/:id
export const revokeSession = async (req, res, next) => {
  try {
    const r = await pool.query('DELETE FROM sessions WHERE id::text = $1 AND user_id = $2 RETURNING token',
      [req.params.id, req.user.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Sessione non trovata' });
    res.json({ success: true, current: r.rows[0].token === req.token });
  } catch (error) { next(error); }
};

// GET /api/auth/passkeys
export const listPasskeys = async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT id, device_type, backed_up, transports, created_at FROM authenticators
       WHERE user_id = $1 ORDER BY created_at DESC`, [req.user.id]);
    res.json({
      passkeys: r.rows.map((p, i) => ({
        id: p.id, createdAt: p.created_at, deviceType: p.device_type, backedUp: !!p.backed_up,
        transports: p.transports || [],
        name: `Passkey ${r.rows.length - i}${p.device_type === 'multiDevice' ? ' (sincronizzata)' : p.device_type === 'singleDevice' ? ' (questo dispositivo)' : ''}`,
      })),
    });
  } catch (error) { next(error); }
};

// DELETE /api/auth/passkeys/:id
export const deletePasskey = async (req, res, next) => {
  try {
    const r = await pool.query('DELETE FROM authenticators WHERE id::text = $1 AND user_id = $2',
      [req.params.id, req.user.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Passkey non trovata' });
    res.json({ success: true });
  } catch (error) { next(error); }
};
