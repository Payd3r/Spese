import express from 'express';
import {
  getAccounts,
  getAccount,
  createAccount,
  updateAccount,
  deleteAccount
} from '../controllers/accountController.js';
import { reconcileAccount } from '../controllers/reconcileController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

router.get('/', getAccounts);
router.get('/:id', getAccount);
router.post('/', createAccount);
router.put('/:id', updateAccount);
router.post('/:id/reconcile', reconcileAccount);
router.delete('/:id', deleteAccount);

export default router;


