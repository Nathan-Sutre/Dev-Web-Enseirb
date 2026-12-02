
import express from 'express';
import { register, login } from '../controllers/auth.controller.js';

const router = express.Router();

// POST /auth/register
router.post('/register', register);

// POST /auth/login
router.post('/login', login);

// POST /auth/refresh
router.post('/refresh', (req, res) => {
    const refreshToken = req.headers['x-refresh-token'];

    if (!refreshToken) {
        return res.status(401).json({
            message: "Refresh token manquant"
        });
    }

    res.status(200).json({
        accessToken: "new_test_access_token",
        refreshToken: "new_test_refresh_token"
    });
});

export default router;