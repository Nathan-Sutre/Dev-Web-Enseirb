import express from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import {
    getComment,
    getMediaComments,
    getMediaRatingAverage,
    getUserComments,
    addComment,
    editComment,
    removeComment,
} from '../controllers/comment.controller.js';

const router = express.Router();

router.use(authenticate);

router.get('/reviews', getUserComments);
router.get('/reviews/:type/:tmdbId', getMediaComments);
router.get('/reviews/:type/:tmdbId/average', getMediaRatingAverage);
router.get('/:id/comment', getComment);
router.post('/:id/comment', addComment);
router.put('/:id/comment', editComment);
router.delete('/:id/comment', removeComment);

export default router;