import { getMovies, getSeries } from './tmdb.service.js';

export const maxTmdbPage = 500; // Defined by TMDB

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

export async function getCatalog() {
    const [movies, series] = await Promise.all([
        getMovies('movie'),
        getSeries('tv'),
    ]);

    return { movies, series };
}

export function getRandomMovies() {
    return randomItems(getMovies, 'movie');
}

export function getRandomSeries() {
    return randomItems(getSeries, 'tv');
}

export async function getRandomCatalogItem() {
    const { movies, series } = await getCatalog();
    const moviePages = availablePages(movies);
    const seriesPages = availablePages(series);
    const totalPages = moviePages + seriesPages;
    if (totalPages === 0) {
        return null;
    }
    const selectedPage = Math.floor(Math.random() * totalPages) + 1;
    const page = selectedPage <= moviePages
        ? (selectedPage === 1 ? movies : await getMovies('movie', selectedPage))
        : (selectedPage - moviePages === 1
            ? series
            : await getSeries('tv', selectedPage - moviePages));
    return randomItem(page);
}
