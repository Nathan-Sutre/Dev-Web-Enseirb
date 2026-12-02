
import express from 'express';
import { register, login, refresh, logout } from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = express.Router();

// Route de test protégée
router.get('/me', authenticate, (req, res) => {
    res.status(200).json({
        message: 'Authentification réussie',
        userId: req.userId,
    });
});

// POST /auth/register
router.post('/register', register);

// POST /auth/login
router.post('/login', login);

// POST /auth/refresh
router.post('/refresh', refresh);

// POST /auth/logout
router.post('/logout', logout);

export default router;