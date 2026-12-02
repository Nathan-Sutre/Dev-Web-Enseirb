import express from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import {
    listFavorites,
    addFavorite,
    removeFavorite,
} from '../controllers/favorites.controller.js';

const router = express.Router();

router.use(authenticate);

router.get('/', listFavorites);
router.post('/', addFavorite);
router.delete('/:id', removeFavorite);

export default router;