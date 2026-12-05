import express from 'express';
import { authMiddleware } from '../middleware/auth.js';
import {
  getOverview, getHistory, syncNow, refreshPricesOnly, updateHolding, getWealthSettings, updateWealthSettings,
} from '../controllers/wealthController.js';

const router = express.Router();
router.use(authMiddleware);
router.get('/overview', getOverview);
router.get('/history', getHistory);
router.post('/sync', syncNow);
router.post('/prices/refresh', refreshPricesOnly);
router.put('/holdings/:id', updateHolding);
router.get('/settings', getWealthSettings);
router.put('/settings', updateWealthSettings);
export default router;
