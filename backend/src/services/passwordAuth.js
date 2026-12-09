import bcrypt from 'bcryptjs';
import crypto from 'crypto';

export const PASSKEY_PLACEHOLDER = 'passkey_user';
export const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_ROUNDS = 12;
// Valid bcrypt hash of a random string, used to equalize timing when no password/user exists.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), BCRYPT_ROUNDS);

export const hasPasswordSet = (hash) => !!hash && hash !== PASSKEY_PLACEHOLDER;

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);

// Constant-time-ish: always runs a bcrypt compare, even when no password is set.
export const verifyPassword = async (password, hash) => {
  const real = hasPasswordSet(hash);
  const ok = await bcrypt.compare(String(password ?? ''), real ? hash : DUMMY_HASH);
  return real && ok;
};

// In-memory failed-attempt limiter keyed by IP+username.
export const createLoginLimiter = ({ max = 5, windowMs = 15 * 60 * 1000, now = () => Date.now() } = {}) => {
  const store = new Map(); // key -> number[] failure timestamps
  const prune = (key) => {
    const t = now();
    const arr = (store.get(key) || []).filter((ts) => t - ts < windowMs);
    if (arr.length) store.set(key, arr); else store.delete(key);
    return arr;
  };
  return {
    // returns 0 if allowed, else seconds to wait
    check(key) {
      const arr = prune(key);
      if (arr.length < max) return 0;
      return Math.max(1, Math.ceil((arr[0] + windowMs - now()) / 1000));
    },
    fail(key) {
      const arr = prune(key);
      arr.push(now());
      store.set(key, arr);
    },
    reset(key) { store.delete(key); },
  };
};
