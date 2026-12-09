import express from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { appInfo, exportData } from '../controllers/appController.js';

export const infoRouter = express.Router();
infoRouter.get('/info', appInfo);

export const exportRouter = express.Router();
exportRouter.get('/', authMiddleware, exportData);
