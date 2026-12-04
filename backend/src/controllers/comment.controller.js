import {
    findComment,
    findMediaComments,
    findMediaRatingAverage,
    findUserComments,
    createComment,
    updateComment,
    deleteComment,
} from '../services/comment.service.js';

function favoriteId(req) {
    const id = Number(req.params.id);
    return /^\d+$/.test(req.params.id) && Number.isSafeInteger(id) && id > 0 ? id : null;
}

function mediaParams(req) {
    const tmdbId = Number(req.params.tmdbId);
    if (!/^\d+$/.test(req.params.tmdbId) || !Number.isSafeInteger(tmdbId) || tmdbId <= 0 ||
        !['movie', 'tv'].includes(req.params.type)) {
        return null;
    }
    return { tmdbId, type: req.params.type };
}

export async function getComment(req, res) {
    const id = favoriteId(req);
    if (!id) {
        return res.status(404).json({ message: 'Commentaire introuvable' });
    }

    try {
        const comment = await findComment(req.userId, id);
        if (!comment) {
            return res.status(404).json({ message: 'Commentaire introuvable' });
        }

        return res.status(200).json(comment);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Impossible de charger le commentaire' });
    }
}

export async function getMediaComments(req, res) {
    const media = mediaParams(req);
    if (!media) {
        return res.status(400).json({ message: 'Film ou série invalide' });
    }

    try {
        const comments = await findMediaComments(media.tmdbId, media.type);
        return res.status(200).json({ comments });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Impossible de charger les commentaires' });
    }
}

export async function getUserComments(req, res) {
    try {
        const comments = await findUserComments(req.userId);
        return res.status(200).json({ comments });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Impossible de charger vos avis' });
    }
}

export async function getMediaRatingAverage(req, res) {
    const media = mediaParams(req);
    if (!media) {
        return res.status(400).json({ message: 'Film ou série invalide' });
    }

    try {
        const rating = await findMediaRatingAverage(media.tmdbId, media.type);
        return res.status(200).json(rating);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Impossible de calculer la moyenne des avis' });
    }
}

export async function addComment(req, res) {
    const id = favoriteId(req);
    if (!id) {
        return res.status(404).json({ message: 'Favori introuvable' });
    }

    const { comment, rating } = req.body ?? {};
    if (typeof comment !== 'string' || !comment.trim()) {
        return res.status(400).json({ message: 'Le commentaire doit être une chaîne non vide' });
    }
    if (rating !== undefined && (!Number.isFinite(rating) || rating < 1 || rating > 5)) {
        return res.status(400).json({ message: 'La note doit être comprise entre 1 et 5' });
    }

    try {
        const created = await createComment(req.userId, id, comment.trim(), rating);
        if (!created) {
            const existing = await findComment(req.userId, id);
            return existing
                ? res.status(409).json({ message: 'Ce favori a déjà un commentaire' })
                : res.status(404).json({ message: 'Favori introuvable' });
        }

        return res.status(201).json({
            comment: comment.trim(),
            ...(rating === undefined ? {} : { rating }),
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Impossible d’ajouter le commentaire' });
    }
}

export async function editComment(req, res) {
    const id = favoriteId(req);
    if (!id) {
        return res.status(404).json({ message: 'Commentaire introuvable' });
    }

    const { comment, rating } = req.body ?? {};
    if (typeof comment !== 'string' || !comment.trim()) {
        return res.status(400).json({ message: 'Le commentaire doit être une chaîne non vide' });
    }
    if (rating !== undefined && (!Number.isFinite(rating) || rating < 1 || rating > 5)) {
        return res.status(400).json({ message: 'La note doit être comprise entre 1 et 5' });
    }

    try {
        const updated = await updateComment(req.userId, id, comment.trim(), rating);
        if (!updated) {
            return res.status(404).json({ message: 'Commentaire introuvable' });
        }

        return res.status(200).json({
            comment: comment.trim(),
            ...(rating === undefined ? {} : { rating }),
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Impossible de modifier le commentaire' });
    }
}

export async function removeComment(req, res) {
    const id = favoriteId(req);
    if (!id) {
        return res.status(404).json({ message: 'Commentaire introuvable' });
    }

    try {
        const deleted = await deleteComment(req.userId, id);
        if (!deleted) {
            return res.status(404).json({ message: 'Commentaire introuvable' });
        }

        return res.status(204).end();
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Impossible de supprimer le commentaire' });
    }
}