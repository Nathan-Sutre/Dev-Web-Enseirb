import 'dotenv/config';

async function getMovies(type, page = 1, query = '', genreId = '') {
    const params = new URLSearchParams({ language: 'fr-FR', page: String(page) });
    const endpoint = query ? 'search/movie' : 'discover/movie';

    if (query) {
        params.set('query', query);
    } else if (genreId) {
        params.set('with_genres', genreId);
    }

    const response = await fetch(
        `https://api.themoviedb.org/3/${endpoint}?${params}`,
        {
            headers: {
                Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
                Accept: 'application/json',
            },
        },
    );

    if (!response.ok) {
        throw new Error(`TMDB a répondu avec le statut ${response.status}`);
    }

    const data = await response.json();
    return data;
}

async function getSeries(type, page = 1, query = '', genreId = '') {
    const params = new URLSearchParams({ language: 'fr-FR', page: String(page) });
    const endpoint = query ? 'search/tv' : 'discover/tv';

    if (query) {
        params.set('query', query);
    } else if (genreId) {
        params.set('with_genres', genreId);
    }

    const response = await fetch(
        `https://api.themoviedb.org/3/${endpoint}?${params}`,
        {
            headers: {
                Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
                Accept: 'application/json',
            },
        },
    );

    if (!response.ok) {
        throw new Error(`TMDB a répondu avec le statut ${response.status}`);
    }

    const data = await response.json();
    return data;
}

async function getDetails(type, id) {
    const response = await fetch(
        `https://api.themoviedb.org/3/${type}/${encodeURIComponent(id)}?language=fr-FR`,
        {
            headers: {
                Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
                Accept: 'application/json',
            },
        },
    );

    if (response.status === 404) {
        return null;
    }
    if (!response.ok) {
        throw new Error(`TMDB a répondu avec le statut ${response.status}`);
    }

    return response.json();
}

async function getGenres(type) {
    const response = await fetch(
        `https://api.themoviedb.org/3/genre/${type}/list?language=fr-FR`,
        {
            headers: {
                Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
                Accept: 'application/json',
            },
        },
    );

    if (!response.ok) {
        throw new Error(`TMDB a répondu avec le statut ${response.status}`);
    }

    const data = await response.json();
    if (!Array.isArray(data.genres)) {
        throw new Error('Liste des genres TMDB invalide.');
    }
    return data;
}

export { getMovies, getSeries, getDetails, getGenres };