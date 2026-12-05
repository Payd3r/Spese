import express from 'express';
import { quickExpense } from '../controllers/webhookController.js';

const router = express.Router();
router.post('/quick-expense', quickExpense); // protetto da Bearer WEBHOOK_API_KEY (non JWT)
export default router;
