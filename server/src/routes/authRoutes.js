import express from 'express';
import { googleLogin, getMe, getAuthConfig } from '../controllers/authController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/config', getAuthConfig);
router.post('/google', googleLogin);
router.get('/me', authenticateToken, getMe);

export default router;
