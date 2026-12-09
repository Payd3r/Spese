import express from 'express';
import {
  getPasskeyStatus,
  generatePasskeyRegisterOptions,
  verifyPasskeyRegistration,
  generatePasskeyLoginOptions,
  verifyPasskeyLogin,
  logout,
  me,
  updateProfile,
} from '../controllers/authController.js';
import {
  loginWithPassword, changePassword, listSessions, revokeSession, listPasskeys, deletePasskey,
} from '../controllers/credentialsController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Passkey endpoints
router.get('/status', getPasskeyStatus);
router.get('/passkey/register-options', generatePasskeyRegisterOptions);
router.post('/passkey/register-verify', verifyPasskeyRegistration);
router.get('/passkey/login-options', generatePasskeyLoginOptions);
router.post('/passkey/login-verify', verifyPasskeyLogin);

router.post('/login', loginWithPassword);

// Authenticated routes
router.post('/logout', authMiddleware, logout);
router.get('/me', authMiddleware, me);
router.put('/profile', authMiddleware, updateProfile);
router.put('/password', authMiddleware, changePassword);
router.get('/sessions', authMiddleware, listSessions);
router.delete('/sessions/:id', authMiddleware, revokeSession);
router.get('/passkeys', authMiddleware, listPasskeys);
router.delete('/passkeys/:id', authMiddleware, deletePasskey);

export default router;
