import {
    findFavorites,
    createFavorite,
    deleteFavorite,
} from '../services/favorites.services.js';

export async function listFavorites(req, res) {
    try {
        const favorites = await findFavorites(req.userId);
        return res.status(200).json(favorites);
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: 'Impossible de charger les favoris',
        });
    }
}

export async function addFavorite(req, res) {
    const { tmdbId, type } = req.body ?? {};

    if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0 ||
        (type !== 'movie' && type !== 'tv')) {
        return res.status(400).json({
            message: 'Il faut un tmdbId entier positif et un type movie ou tv',
        });
    }

    try {
        const favorite = await createFavorite(req.userId, tmdbId, type);
        return res.status(201).json(favorite);
    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(409).json({
                message: 'Ce média est déjà dans tes favoris',
            });
        }

        console.error(error);
        return res.status(500).json({
            message: 'Impossible d’ajouter le favori',
        });
    }
}

export async function removeFavorite(req, res) {
    const id = Number(req.params.id);

    if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(id) || id <= 0) {
        return res.status(404).json({ message: 'Favori introuvable' });
    }

    try {
        const deleted = await deleteFavorite(req.userId, id);

        if (!deleted) {
            return res.status(404).json({ message: 'Favori introuvable' });
        }

        return res.status(204).end();
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: 'Impossible de supprimer le favori',
        });
    }
}