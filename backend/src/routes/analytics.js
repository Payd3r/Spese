import express from 'express';
import { authMiddleware } from '../middleware/auth.js';
import * as c from '../controllers/analyticsController.js';

const router = express.Router();
router.use(authMiddleware);
router.get('/summary', c.summary);
router.get('/savings-rate', c.savingsRate);
router.get('/fees', c.fees);
router.get('/month-forecast', c.monthForecast);
router.get('/spending-pace', c.spendingPace);
router.get('/recurring', c.listRecurring);
router.post('/recurring', c.saveRecurring);
router.put('/recurring/:id', c.saveRecurring);
router.delete('/recurring/:id', c.deleteRecurring);
export default router;
