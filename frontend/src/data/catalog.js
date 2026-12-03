const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '')
const cachedRequests = new Map()
const fallbackGenres = new Map([[10749, 'Romance']])

async function request(path) {
  const response = await fetch(`${apiUrl}${path}`, { cache: 'no-store' })
  if (!response.ok) {
    const error = new Error(`Impossible de charger les données (HTTP ${response.status}).`)
    error.status = response.status
    throw error
  }
  return response.json()
}

function normalizeMedia(item, type, genres = new Map()) {
  const date = type === 'series' ? item.first_air_date : item.release_date
  const genreNames = item.genres?.length
    ? item.genres.map((genre) => {
        if (typeof genre?.name !== 'string' || !genre.name) {
          throw new Error('Le backend a renvoyé un genre invalide.')
        }
        return genre.name
      })
    : (item.genre_ids ?? []).map((id) => {
        const name = genres.get(id) ?? fallbackGenres.get(id)
        if (!name) throw new Error(`Genre TMDB inconnu : ${id}.`)
        return name
      })
  return {
    id: item.id,
    type,
    title: type === 'series' ? item.name : item.title,
    year: date?.slice(0, 4) || 'Année non renseignée',
    genres: genreNames,
    duration: type === 'series'
      ? (item.number_of_seasons ? `${item.number_of_seasons} saison(s)` : '')
      : (item.runtime ? `${Math.floor(item.runtime / 60)} h ${String(item.runtime % 60).padStart(2, '0')}` : ''),
    score: typeof item.vote_average === 'number' ? item.vote_average.toFixed(1) : '—',
    poster: item.poster_path?.replace(/^\//, '') || null,
    backdrop: item.backdrop_path?.replace(/^\//, '') || null,
    description: item.overview || 'Aucun résumé disponible.',
  }
}

async function normalizeList(data, type) {
  const items = Array.isArray(data) ? data : data?.results
  if (!Array.isArray(items)) {
    throw new Error('Le backend a renvoyé une liste de titres invalide.')
  }
  const genres = await genresForItems(items, type)
  return items.map((item) => normalizeMedia(item, type, genres))
}

function getCached(path, normalize) {
  if (!cachedRequests.has(path)) {
    const pending = request(path)
      .then(normalize)
      .catch((error) => {
        cachedRequests.delete(path)
        throw error
      })
    cachedRequests.set(path, pending)
  }
  return cachedRequests.get(path)
}

export function getGenres(type) {
  const path = type === 'series' ? '/genres/series' : '/genres/films'
  return getCached(path, (data) => {
    if (!Array.isArray(data?.genres) || data.genres.some((genre) =>
      !Number.isInteger(genre?.id) || typeof genre.name !== 'string' || !genre.name,
    )) {
      throw new Error('Le backend a renvoyé une liste de genres invalide.')
    }
    return new Map(data.genres.map((genre) => [genre.id, genre.name]))
  })
}

async function genresForItems(items, type) {
  if (items.some((item) => !item.genres?.length && item.genre_ids?.length)) {
    return getGenres(type)
  }
  return new Map()
}

async function normalizeSingle(item, type) {
  const genres = await genresForItems([item], type)
  return normalizeMedia(item, type, genres)
}

export async function getMovies(page = 1, query = '') {
  if (page !== 1 || query) return (await getCatalogPage(false, page, query)).items
  return getCached('/films', (data) => normalizeList(data, 'movie'))
}

export async function getSeries(page = 1, query = '') {
  if (page !== 1 || query) return (await getCatalogPage(true, page, query)).items
  return getCached('/series', (data) => normalizeList(data, 'series'))
}

export async function getCatalog() {
  return getCached('/catalog', async (data) => {
    const [movies, series] = await Promise.all([
      normalizeList(data.movies, 'movie'),
      normalizeList(data.series, 'series'),
    ])
    return [...movies, ...series]
  })
}

function getTmdbCatalogPage(isSeries, page, query, genreId) {
  const path = isSeries ? '/series' : '/films'
  const type = isSeries ? 'series' : 'movie'
  const params = new URLSearchParams({ page: String(page), q: query })
  if (genreId) params.set('genreId', String(genreId))
  return getCached(`${path}?${params}`, async (data) => {
    if (!Number.isSafeInteger(data?.total_pages) || data.total_pages < 0) {
      throw new Error('Le backend a renvoyé un nombre de pages invalide.')
    }
    return {
      items: await normalizeList(data, type),
      totalPages: Math.min(data.total_pages, 500),
      totalResults: data.total_results,
      results: data.results,
    }
  })
}

export async function getCatalogPage(isSeries, page = 1, query = '') {
  const { items, totalPages } = await getTmdbCatalogPage(isSeries, page, query)
  return { items, totalPages }
}

export async function getDisplayCatalogPage(isSeries, page, query, genreId, signal) {
  const pageSize = 18
  const tmdbPageSize = 20
  const start = (page - 1) * pageSize
  if (query && genreId) {
    const matches = []
    let totalPages = 1
    for (let tmdbPage = 1; tmdbPage <= totalPages; tmdbPage++) {
      signal?.throwIfAborted()
      const result = await getTmdbCatalogPage(isSeries, tmdbPage, query)
      totalPages = result.totalPages
      result.results.forEach((item, index) => {
        if (item.genre_ids?.includes(genreId) || item.genres?.some((genre) => genre.id === genreId)) {
          matches.push(result.items[index])
        }
      })
    }

    return {
      items: matches.slice(start, start + pageSize),
      totalPages: Math.ceil(matches.length / pageSize),
    }
  }

  const tmdbPage = Math.floor(start / tmdbPageSize) + 1
  const offset = start % tmdbPageSize
  const first = await getTmdbCatalogPage(isSeries, tmdbPage, query, genreId)
  const maxResults = first.totalPages * tmdbPageSize
  const totalResults = Math.min(first.totalResults ?? maxResults, maxResults)
  const items = first.items.slice(offset, offset + pageSize)

  if (offset + pageSize > tmdbPageSize && tmdbPage < first.totalPages) {
    const next = await getTmdbCatalogPage(isSeries, tmdbPage + 1, query, genreId)
    items.push(...next.items.slice(0, offset + pageSize - tmdbPageSize))
  }

  return { items, totalPages: Math.ceil(totalResults / pageSize) }
}

export async function getMedia(id, isSeries = false) {
  const type = isSeries ? 'series' : 'movie'
  const path = isSeries ? '/series' : '/films'
  return getCached(`${path}/${encodeURIComponent(id)}`, (item) => normalizeSingle(item, type))
}

export async function getRandomMedia() {
  return getCached('/catalog/random', (item) =>
    normalizeSingle(item, item.media_type === 'tv' || item.name ? 'series' : 'movie'),
  )
}

export async function getRandomMovies() {
  return getCached('/films/random/10', (data) => normalizeList(data, 'movie'))
}

export async function getRandomSeries() {
  return getCached('/series/random/10', (data) => normalizeList(data, 'series'))
}
