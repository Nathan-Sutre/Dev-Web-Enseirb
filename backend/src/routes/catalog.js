import express from 'express';
import { getMovies, getSeries, getDetails, getGenres } from './tmdb.js';

const router = express.Router();
const maxTmdbPage = 500; // Defined by TMDB

router.get('/genres/:type', async (req, res) => {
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
});

function availablePages(response) {
    if (!Number.isSafeInteger(response.total_pages) || response.total_pages < 0) {
        throw new Error('Nombre de pages TMDB invalide.');
    }
    return Math.min(response.total_pages, maxTmdbPage);
}

function randomItem(response) {
    if (!Array.isArray(response.results) || response.results.length === 0) {
        throw new Error('La page TMDB ne contient aucun résultat.');
    }
    return response.results[Math.floor(Math.random() * response.results.length)];
}

async function randomItems(getList, type) {
    const firstPage = await getList(type);
    const pageCount = availablePages(firstPage);
    if (pageCount === 0) {
        return null;
    }

    return Promise.all(Array.from({ length: 10 }, async () => {
        const page = Math.floor(Math.random() * pageCount) + 1;
        const response = page === 1 ? firstPage : await getList(type, page);
        return randomItem(response);
    }));
}

router.get('/films', async (req, res) => {
    const { page: pageParam = '1', q = '' } = req.query;
    try {
        const page = typeof pageParam === 'string' ? Number(pageParam) : NaN;
        if (!Number.isInteger(page) || page < 1 || page > maxTmdbPage) {
            return res.status(400).json({ message: 'La page doit être un entier entre 1 et 500.' });
        }
        if (typeof q !== 'string') {
            return res.status(400).json({ message: 'La recherche doit être une chaîne de caractères.' });
        }
        const films = await getMovies('movie', page, q.trim());
        res.status(200).json(films);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les films TMDB.' });
    }
});

router.get('/series', async (req, res) => {
    const { page: pageParam = '1', q = '' } = req.query;
    try {
        const page = typeof pageParam === 'string' ? Number(pageParam) : NaN;
        if (!Number.isInteger(page) || page < 1 || page > maxTmdbPage) {
            return res.status(400).json({ message: 'La page doit être un entier entre 1 et 500.' });
        }
        if (typeof q !== 'string') {
            return res.status(400).json({ message: 'La recherche doit être une chaîne de caractères.' });
        }
        const series = await getSeries('tv', page, q.trim());
        res.status(200).json(series);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les séries TMDB.' });
    }
});

router.get('/catalog', async (req, res) => {
    try {
        const [movies, series] = await Promise.all([
            getMovies('movie'),
            getSeries('tv'),
        ]);

        res.json({ movies, series });
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger le catalogue TMDB.' });
    }
});

router.get('/series/random/10', async (req, res) => {
    try {
        const series = await randomItems(getSeries, 'tv');
        if (!series) {
            return res.status(404).json({ message: 'Aucune série trouvée sur TMDB.' });
        }
        res.status(200).json(series);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les séries TMDB.' });
    }
});

router.get('/films/random/10', async (req, res) => {
    try {
        const films = await randomItems(getMovies, 'movie');
        if (!films) {
            return res.status(404).json({ message: 'Aucun film trouvé sur TMDB.' });
        }
        res.status(200).json(films);
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger les films TMDB.' });
    }
});

router.get('/catalog/random', async (req, res) => {
    try {
        const [movies, series] = await Promise.all([
            getMovies('movie'),
            getSeries('tv'),
        ]);
        const moviePages = availablePages(movies);
        const seriesPages = availablePages(series);
        const totalPages = moviePages + seriesPages;
        if (totalPages === 0) {
            return res.status(404).json({ message: 'Aucune œuvre trouvée dans le catalogue TMDB.' });
        }
        const selectedPage = Math.floor(Math.random() * totalPages) + 1;
        const page = selectedPage <= moviePages
            ? (selectedPage === 1 ? movies : await getMovies('movie', selectedPage))
            : (selectedPage - moviePages === 1
                ? series
                : await getSeries('tv', selectedPage - moviePages));
        res.status(200).json(randomItem(page));
    } catch (error) {
        console.error(error.message);
        res.status(502).json({ message: 'Impossible de charger le catalogue TMDB.' });
    }
});

router.get('/films/:id', async (req, res) => {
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
});

router.get('/series/:id', async (req, res) => {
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
});

export default router;
