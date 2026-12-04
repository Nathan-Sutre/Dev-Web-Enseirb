
import express from 'express';
import { register, login, refresh, logout, changeUserPassword, deleteAccount } from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = express.Router();

// POST /auth/register
router.post('/register', register);

// POST /auth/login
router.post('/login', login);

// POST /auth/refresh
router.post('/refresh', refresh);

// POST /auth/logout
router.post('/logout', logout);

// Routes protégées
router.put('/password', authenticate, changeUserPassword);
router.delete('/account', authenticate, deleteAccount);

export default router;