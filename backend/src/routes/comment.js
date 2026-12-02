import express from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import {
    getComment,
    addComment,
    editComment,
    removeComment,
} from '../controllers/comment.controller.js';

const router = express.Router();

router.use(authenticate);

router.get('/:id/comment', getComment);
router.post('/:id/comment', addComment);
router.put('/:id/comment', editComment);
router.delete('/:id/comment', removeComment);

export default router;