import { afterAll, beforeAll, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import express from 'express';
import catalogRoutes from '../routes/catalog.js';

const originalFetch = globalThis.fetch;
const movies = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, title: `Film ${index + 1}` }));
const series = Array.from({ length: 12 }, (_, index) => ({ id: index + 101, name: `Série ${index + 1}` }));
let server;
let baseUrl;
let moviePages = 3;
let seriesPages = 7;
let emptyPage = false;
let failPage = false;
let failGenres = false;
let requests = [];

function pageResults(items, page) {
    return page === 1 ? items : items.map((item) => ({ ...item, id: item.id + page * 1000 }));
}

beforeAll(async () => {
    globalThis.fetch = async (url, options) => {
        const parsed = new URL(url);
        if (parsed.hostname !== 'api.themoviedb.org') {
            return originalFetch(url, options);
        }
        if (['/3/discover/movie', '/3/discover/tv', '/3/search/movie', '/3/search/tv'].includes(parsed.pathname)) {
            const isMovie = parsed.pathname.endsWith('/movie');
            const page = Number(parsed.searchParams.get('page'));
            const query = parsed.searchParams.get('query');
            const genreId = parsed.searchParams.get('with_genres');
            requests.push({ type: isMovie ? 'movie' : 'tv', page, ...(query ? { query } : {}), ...(genreId ? { genreId } : {}) });
            if (page > 1 && failPage) {
                return Response.json({ status_message: 'Unavailable' }, { status: 503 });
            }
            const totalPages = isMovie ? moviePages : seriesPages;
            const items = isMovie ? movies : series;
            return Response.json({
                page,
                total_pages: totalPages,
                results: totalPages === 0 || (page > 1 && emptyPage) ? [] : pageResults(items, page),
            });
        }
        if (parsed.pathname === '/3/genre/movie/list' || parsed.pathname === '/3/genre/tv/list') {
            assert.equal(parsed.searchParams.get('language'), 'fr-FR');
            if (failGenres) {
                return Response.json({ status_message: 'Unavailable' }, { status: 503 });
            }
            const name = parsed.pathname.includes('/movie/') ? 'Science-Fiction' : 'Science-Fiction & Fantastique';
            return Response.json({ genres: [{ id: 123, name }] });
        }
        if (parsed.pathname === '/3/movie/999' || parsed.pathname === '/3/tv/999') {
            assert.equal(parsed.searchParams.get('language'), 'fr-FR');
            return Response.json({ id: 999, detail: true });
        }
        if (parsed.pathname.endsWith('/404')) {
            return Response.json({ status_message: 'Not found' }, { status: 404 });
        }
        return Response.json({ status_message: 'Unavailable' }, { status: 503 });
    };

    const app = express();
    app.use(catalogRoutes);
    server = await new Promise((resolve, reject) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
        listening.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
    globalThis.fetch = originalFetch;
    if (!server) return;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('les genres sont récupérés auprès de TMDB pour chaque type', async () => {
    for (const [type, name] of [['films', 'Science-Fiction'], ['series', 'Science-Fiction & Fantastique']]) {
        const response = await originalFetch(`${baseUrl}/genres/${type}`);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { genres: [{ id: 123, name }] });
    }
    assert.equal((await originalFetch(`${baseUrl}/genres/inconnu`)).status, 400);
    try {
        failGenres = true;
        assert.equal((await originalFetch(`${baseUrl}/genres/films`)).status, 502);
    } finally {
        failGenres = false;
    }
});

test('les listes conservent les réponses TMDB', async () => {
    const list = await originalFetch(`${baseUrl}/films`);
    assert.deepEqual(await list.json(), { page: 1, total_pages: 3, results: movies });
    const seriesList = await originalFetch(`${baseUrl}/series`);
    assert.deepEqual(await seriesList.json(), { page: 1, total_pages: 7, results: series });
    const catalog = await originalFetch(`${baseUrl}/catalog`);
    assert.deepEqual(await catalog.json(), {
        movies: { page: 1, total_pages: 3, results: movies },
        series: { page: 1, total_pages: 7, results: series },
    });
});

test('pagination et recherche sont transmises à TMDB et les paramètres invalides sont refusés', async () => {
    for (const [path, type] of [['films', 'movie'], ['series', 'tv']]) {
        requests = [];
        const response = await originalFetch(`${baseUrl}/${path}?page=2&q=film%20test`);
        assert.equal(response.status, 200);
        assert.equal((await response.json()).page, 2);
        assert.deepEqual(requests, [{ type, page: 2, query: 'film test' }]);
        requests = [];
        assert.equal((await originalFetch(`${baseUrl}/${path}?page=2&genreId=18`)).status, 200);
        assert.deepEqual(requests, [{ type, page: 2, genreId: '18' }]);
        for (const query of ['genreId=0', 'genreId=18&genreId=35', 'page=0', 'page=501', 'page=1.5', 'page%5Bx%5D=1', 'q%5Bx%5D=test']) {
            assert.equal((await originalFetch(`${baseUrl}/${path}?${query}`)).status, 400);
        }
    }
});

test('dix tirages choisissent chacun une page et un élément', async () => {
    vi.spyOn(Math, 'random').mockImplementation(() => 0.999);
    for (const [path, type, page, available] of [
        ['films', 'movie', 3, movies],
        ['series', 'tv', 7, series],
    ]) {
        requests = [];
        const response = await originalFetch(`${baseUrl}/${path}/random/10`);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), Array(10).fill(pageResults(available, page).at(-1)));
        assert.deepEqual(requests, [{ type, page: 1 }, ...Array(10).fill({ type, page })]);
    }
});

test('le catalogue choisit parmi le total des pages de films et de séries', async () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => 0.1);
    requests = [];
    const movie = await originalFetch(`${baseUrl}/catalog/random`);
    assert.equal(movie.status, 200);
    assert.deepEqual(await movie.json(), pageResults(movies, 2)[1]);
    assert.deepEqual(requests, [{ type: 'movie', page: 1 }, { type: 'tv', page: 1 }, { type: 'movie', page: 2 }]);

    random.mockImplementation(() => 0.9);
    requests = [];
    const serie = await originalFetch(`${baseUrl}/catalog/random`);
    assert.equal(serie.status, 200);
    assert.deepEqual(await serie.json(), pageResults(series, 7)[10]);
    assert.deepEqual(requests, [{ type: 'movie', page: 1 }, { type: 'tv', page: 1 }, { type: 'tv', page: 7 }]);
});

test('les tirages respectent la limite TMDB de 500 pages', async () => {
    vi.spyOn(Math, 'random').mockImplementation(() => 0.999);
    moviePages = 10000;
    requests = [];
    try {
        const response = await originalFetch(`${baseUrl}/films/random/10`);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), Array(10).fill(pageResults(movies, 500).at(-1)));
        assert.ok(requests.every(({ page }) => page <= 500));
    } finally {
        moviePages = 3;
    }
});

test('la première page est réutilisée et une catégorie vide reste exclue', async () => {
    vi.spyOn(Math, 'random').mockImplementation(() => 0);
    requests = [];
    const films = await originalFetch(`${baseUrl}/films/random/10`);
    assert.equal(films.status, 200);
    assert.deepEqual(await films.json(), Array(10).fill(movies[0]));
    assert.deepEqual(requests, [{ type: 'movie', page: 1 }]);

    moviePages = 0;
    try {
        requests = [];
        const catalog = await originalFetch(`${baseUrl}/catalog/random`);
        assert.equal(catalog.status, 200);
        assert.deepEqual(await catalog.json(), series[0]);
        assert.deepEqual(requests, [{ type: 'movie', page: 1 }, { type: 'tv', page: 1 }]);
    } finally {
        moviePages = 3;
    }
});

test('une catégorie ou un catalogue vide renvoie 404', async () => {
    moviePages = 0;
    seriesPages = 0;
    try {
        for (const path of ['catalog/random', 'films/random/10', 'series/random/10']) {
            assert.equal((await originalFetch(`${baseUrl}/${path}`)).status, 404);
        }
    } finally {
        moviePages = 3;
        seriesPages = 7;
    }
});

test('une erreur ou une page vide sur un tirage renvoie 502', async () => {
    vi.spyOn(Math, 'random').mockImplementation(() => 0.999);
    try {
        failPage = true;
        assert.equal((await originalFetch(`${baseUrl}/films/random/10`)).status, 502);
        failPage = false;
        emptyPage = true;
        assert.equal((await originalFetch(`${baseUrl}/catalog/random`)).status, 502);
    } finally {
        failPage = false;
        emptyPage = false;
    }
});

test('les détails par ID utilisent TMDB et distinguent les erreurs', async () => {
    for (const path of ['films', 'series']) {
        const detail = await originalFetch(`${baseUrl}/${path}/999`);
        assert.equal(detail.status, 200);
        assert.deepEqual(await detail.json(), { id: 999, detail: true });
        assert.equal((await originalFetch(`${baseUrl}/${path}/404`)).status, 404);
        assert.equal((await originalFetch(`${baseUrl}/${path}/invalid`)).status, 400);
        assert.equal((await originalFetch(`${baseUrl}/${path}/500`)).status, 502);
    }
});
