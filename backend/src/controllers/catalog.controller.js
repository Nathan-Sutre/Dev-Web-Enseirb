import { getMovies, getSeries, getDetails, getGenres } from '../services/tmdb.service.js';
import {
    maxTmdbPage,
    getCatalog,
    getRandomMovies,
    getRandomSeries,
    getRandomCatalogItem,
} from '../services/catalog.service.js';

export async function listGenres(req, res) {
    const types = { films: 'movie', series: 'tv' };
    const type = types[req.params.type];
    if (!Object.hasOwn(types, req.params.type)) {
        return res.status(400).json({ message: 'Type de genre invalide.' });
    }

    try {
        res.json(await getGenres(type));
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les genres TMDB.' });
    }
}

export async function listMovies(req, res) {
    const { page: pageParam = '1', q = '', genreId } = req.query;
    try {
        const page = typeof pageParam === 'string' ? Number(pageParam) : NaN;
        if (!Number.isInteger(page) || page < 1 || page > maxTmdbPage) {
            return res.status(400).json({ message: 'La page doit être un entier entre 1 et 500.' });
        }
        if (typeof q !== 'string') {
            return res.status(400).json({ message: 'La recherche doit être une chaîne de caractères.' });
        }
        if (genreId !== undefined && (typeof genreId !== 'string' || !/^[1-9]\d*$/.test(genreId) || !Number.isSafeInteger(Number(genreId)))) {
            return res.status(400).json({ message: 'Le genre doit être un entier positif.' });
        }
        const films = await getMovies('movie', page, q.trim(), genreId);
        res.status(200).json(films);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les films TMDB.' });
    }
}

export async function listSeries(req, res) {
    const { page: pageParam = '1', q = '', genreId } = req.query;
    try {
        const page = typeof pageParam === 'string' ? Number(pageParam) : NaN;
        if (!Number.isInteger(page) || page < 1 || page > maxTmdbPage) {
            return res.status(400).json({ message: 'La page doit être un entier entre 1 et 500.' });
        }
        if (typeof q !== 'string') {
            return res.status(400).json({ message: 'La recherche doit être une chaîne de caractères.' });
        }
        if (genreId !== undefined && (typeof genreId !== 'string' || !/^[1-9]\d*$/.test(genreId) || !Number.isSafeInteger(Number(genreId)))) {
            return res.status(400).json({ message: 'Le genre doit être un entier positif.' });
        }
        const series = await getSeries('tv', page, q.trim(), genreId);
        res.status(200).json(series);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les séries TMDB.' });
    }
}

export async function listCatalog(req, res) {
    try {
        res.json(await getCatalog());
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger le catalogue TMDB.' });
    }
}

export async function randomSeries(req, res) {
    try {
        const series = await getRandomSeries();
        if (!series) {
            return res.status(404).json({ message: 'Aucune série trouvée sur TMDB.' });
        }
        res.status(200).json(series);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les séries TMDB.' });
    }
}

export async function randomMovies(req, res) {
    try {
        const films = await getRandomMovies();
        if (!films) {
            return res.status(404).json({ message: 'Aucun film trouvé sur TMDB.' });
        }
        res.status(200).json(films);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les films TMDB.' });
    }
}

export async function randomCatalogItem(req, res) {
    try {
        const item = await getRandomCatalogItem();
        if (!item) {
            return res.status(404).json({ message: 'Aucune œuvre trouvée dans le catalogue TMDB.' });
        }
        res.status(200).json(item);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger le catalogue TMDB.' });
    }
}

export async function movieDetails(req, res) {
    if (!/^0*[1-9]\d*$/.test(req.params.id)) {
        return res.status(400).json({ message: 'Identifiant de film invalide.' });
    }

    try {
        const film = await getDetails('movie', req.params.id);

        if (!film) {
            return res.status(404).json({ message: 'Film introuvable' });
        }

        res.status(200).json(film);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les films TMDB.' });
    }
}

export async function seriesDetails(req, res) {
    if (!/^0*[1-9]\d*$/.test(req.params.id)) {
        return res.status(400).json({ message: 'Identifiant de série invalide.' });
    }

    try {
        const serie = await getDetails('tv', req.params.id);

        if (!serie) {
            return res.status(404).json({ message: 'Série introuvable' });
        }

        res.status(200).json(serie);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les séries TMDB.' });
    }
}
