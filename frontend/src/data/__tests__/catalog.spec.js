import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let getCatalog, getCatalogPage, getMedia, getMovies, getRandomMedia, getRandomMovies, getRandomSeries, getSeries

beforeEach(async () => {
  vi.resetModules()
  ;({ getCatalog, getCatalogPage, getMedia, getMovies, getRandomMedia, getRandomMovies, getRandomSeries, getSeries } = await import('../catalog'))
})

afterEach(() => vi.unstubAllGlobals())

function respond(data) {
  vi.stubGlobal('fetch', vi.fn(async (url) => ({
    ok: true,
    json: async () => url.endsWith('/genres/films')
      ? { genres: [{ id: 878, name: 'Science-fiction' }, { id: 18, name: 'Drame' }] }
      : data,
  })))
}

describe('API du catalogue', () => {
  it('adapte une page TMDB au format des cartes', async () => {
    respond({
      page: 1,
      results: [{
        id: 42, title: 'Orbite', release_date: '2024-06-01', genre_ids: [878, 18],
        poster_path: '/orbite.jpg', vote_average: 8.25, overview: 'Une aventure.',
      }],
    })
    expect(await getMovies()).toEqual([expect.objectContaining({
      id: 42, type: 'movie', title: 'Orbite', year: '2024',
      genres: ['Science-fiction', 'Drame'], poster: 'orbite.jpg', score: '8.3',
    })])
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/films$/), { cache: 'no-store' })
  })

  it('préserve le type lorsque le film et la série partagent un identifiant', async () => {
    respond({
      movies: [{ id: 1, title: 'Film' }],
      series: { results: [{ id: 1, name: 'Série' }] },
    })
    expect((await getCatalog()).map(({ id, type, title }) => ({ id, type, title }))).toEqual([
      { id: 1, type: 'movie', title: 'Film' },
      { id: 1, type: 'series', title: 'Série' },
    ])
  })

  it('charge la fiche depuis son endpoint et non depuis une liste populaire', async () => {
    respond({ id: 42, name: 'Série', number_of_seasons: 3, genres: [{ name: 'Drame' }, { name: 'Mystère' }] })
    expect(await getMedia(42, true)).toMatchObject({
      id: 42, type: 'series', duration: '3 saison(s)', genres: ['Drame', 'Mystère'],
    })
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/series\/42$/), { cache: 'no-store' })
  })

  it('identifie une série sélectionnée au hasard par TMDB', async () => {
    respond({ id: 7, name: 'Série au hasard' })
    expect(await getRandomMedia()).toMatchObject({ type: 'series', title: 'Série au hasard', genres: [] })
  })

  it('utilise les genres TMDB distincts des films et des séries et les garde en cache', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const path = new URL(url).pathname
      const data = {
        '/films': [{ id: 1, title: 'Film', genre_ids: [42] }],
        '/series': [{ id: 2, name: 'Série', genre_ids: [42] }],
        '/films/random/10': [{ id: 3, title: 'Autre film', genre_ids: [42] }],
        '/genres/films': { genres: [{ id: 42, name: 'Genre film TMDB' }] },
        '/genres/series': { genres: [{ id: 42, name: 'Genre série TMDB' }] },
      }[path]
      return { ok: true, json: async () => data }
    }))
    expect(await getMovies()).toMatchObject([{ genres: ['Genre film TMDB'] }])
    expect(await getSeries()).toMatchObject([{ genres: ['Genre série TMDB'] }])
    expect(await getRandomMovies()).toMatchObject([{ genres: ['Genre film TMDB'] }])
    expect(fetch.mock.calls.filter(([url]) => url.includes('/genres/'))).toHaveLength(2)
  })

  it('signale un échec des genres et permet de réessayer', async () => {
    let attempts = 0
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url.endsWith('/genres/films')) {
        attempts += 1
        if (attempts === 1) return { ok: false, status: 502 }
        return { ok: true, json: async () => ({ genres: [{ id: 42, name: 'Genre TMDB' }] }) }
      }
      return { ok: true, json: async () => [{ id: 1, title: 'Film', genre_ids: [42] }] }
    }))
    await expect(getMovies()).rejects.toThrow('502')
    expect(await getMovies()).toMatchObject([{ genres: ['Genre TMDB'] }])
    expect(attempts).toBe(2)
  })

  it('signale un identifiant de genre inconnu plutôt que de le masquer', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => ({
      ok: true,
      json: async () => url.endsWith('/genres/films')
        ? { genres: [{ id: 1, name: 'Genre connu' }] }
        : [{ id: 1, title: 'Film', genre_ids: [1, 42] }],
    })))
    await expect(getMovies()).rejects.toThrow('Genre TMDB inconnu : 42')
  })

  it('reconnaît le genre Romance (10749) si TMDB ne le renvoie pas dans sa liste', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => ({
      ok: true,
      json: async () => url.endsWith('/genres/films')
        ? { genres: [{ id: 18, name: 'Drame' }] }
        : [{ id: 1, title: 'Film romantique', genre_ids: [10749] }],
    })))
    expect(await getMovies()).toMatchObject([{ genres: ['Romance'] }])
  })

  it('appelle les endpoints de sélection aléatoire par type', async () => {
    respond([{ id: 7, title: 'Film', name: 'Série' }])
    expect((await getRandomMovies())[0].type).toBe('movie')
    expect(fetch).toHaveBeenLastCalledWith(expect.stringMatching(/\/films\/random\/10$/), { cache: 'no-store' })
    expect((await getRandomSeries())[0].type).toBe('series')
    expect(fetch).toHaveBeenLastCalledWith(expect.stringMatching(/\/series\/random\/10$/), { cache: 'no-store' })
  })

  it('réutilise chaque tirage, y compris les requêtes simultanées, puis repart à zéro au rechargement', async () => {
    let generation = 1
    vi.stubGlobal('fetch', vi.fn(async (url) => ({
      ok: true,
      json: async () => url.endsWith('/catalog/random')
        ? { id: generation, title: `Film ${generation}` }
        : [{ id: generation, title: `Film ${generation}`, name: `Série ${generation}` }],
    })))
    const [first, concurrent] = await Promise.all([getRandomMovies(), getRandomMovies()])
    expect(concurrent).toEqual(first)
    expect(await getRandomMovies()).toEqual(first)
    expect(fetch).toHaveBeenCalledTimes(1)

    const series = await getRandomSeries()
    expect(await getRandomSeries()).toEqual(series)
    expect(fetch).toHaveBeenCalledTimes(2)

    const featured = await getRandomMedia()
    expect(await getRandomMedia()).toEqual(featured)
    expect(fetch).toHaveBeenCalledTimes(3)

    generation = 2
    vi.resetModules()
    const reloaded = await import('../catalog')
    expect(await reloaded.getRandomMedia()).toMatchObject({ id: 2 })
    expect(await reloaded.getRandomMovies()).toMatchObject([{ id: 2 }])
    expect(await reloaded.getRandomSeries()).toMatchObject([{ id: 2 }])
    expect(fetch).toHaveBeenCalledTimes(6)
  })

  it('ne conserve pas une requête aléatoire en échec', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 502 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 8, title: 'Film' }) }))
    await expect(getRandomMedia()).rejects.toThrow('502')
    expect(await getRandomMedia()).toMatchObject({ id: 8 })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('conserve les listes et les fiches par URL pendant la navigation', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const path = new URL(url).pathname
      const data = {
        '/films': [{ id: 1, title: 'Film' }],
        '/series': [{ id: 1, name: 'Série' }],
        '/catalog': { movies: [{ id: 1, title: 'Film' }], series: [{ id: 1, name: 'Série' }] },
        '/films/1': { id: 1, title: 'Film détaillé' },
        '/series/1': { id: 1, name: 'Série détaillée' },
      }[path]
      return { ok: true, json: async () => data }
    }))

    await Promise.all([getMovies(), getMovies()])
    await getMovies()
    await getSeries()
    await getSeries()
    await getCatalog()
    await getCatalog()
    await getMedia(1)
    await getMedia(1)
    await getMedia(1, true)
    await getMedia(1, true)
    expect(fetch).toHaveBeenCalledTimes(5)

    vi.resetModules()
    const reloaded = await import('../catalog')
    await reloaded.getMovies()
    await reloaded.getSeries()
    expect(fetch).toHaveBeenCalledTimes(7)
  })

  it('met en cache chaque page et recherche séparément avec les genres TMDB', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const parsed = new URL(url)
      const data = parsed.pathname === '/genres/films'
        ? { genres: [{ id: 42, name: 'Genre TMDB' }] }
        : {
            total_pages: 700,
            results: [{ id: Number(parsed.searchParams.get('page')), title: parsed.searchParams.get('q'), genre_ids: [42] }],
          }
      return { ok: true, json: async () => data }
    }))

    const first = await getCatalogPage(false, 1, 'film & série')
    expect(first).toMatchObject({ totalPages: 500, items: [{ id: 1, title: 'film & série', genres: ['Genre TMDB'] }] })
    expect(await getCatalogPage(false, 1, 'film & série')).toEqual(first)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(await getCatalogPage(false, 2, 'film & série')).toMatchObject({ items: [{ id: 2 }] })
    expect(await getMovies(2, 'film & série')).toMatchObject([{ id: 2 }])
    await getCatalogPage(false, 1, 'autre')
    expect(fetch).toHaveBeenCalledTimes(4)

    vi.resetModules()
    const reloaded = await import('../catalog')
    await reloaded.getCatalogPage(false, 1, 'film & série')
    expect(fetch).toHaveBeenCalledTimes(6)
  })

  it.each([false, true])('affiche les titres consécutifs par groupes de 18 (séries : %s)', async (isSeries) => {
    const { getDisplayCatalogPage } = await import('../catalog')
    const titles = Array.from({ length: 38 }, (_, index) => ({
      id: index + 1,
      title: 'Film',
      name: 'Série',
    }))
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const page = Number(new URL(url).searchParams.get('page'))
      return {
        ok: true,
        json: async () => ({
          results: titles.slice((page - 1) * 20, page * 20),
          total_pages: 2,
          total_results: titles.length,
        }),
      }
    }))

    const first = await getDisplayCatalogPage(isSeries, 1, '')
    const second = await getDisplayCatalogPage(isSeries, 2, '')
    const last = await getDisplayCatalogPage(isSeries, 3, '')
    expect([first, second, last].map(({ items }) => items.length)).toEqual([18, 18, 2])
    expect([...first.items, ...second.items, ...last.items].map(({ id }) => id))
      .toEqual(titles.map(({ id }) => id))
    expect(last.totalPages).toBe(3)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('signale une pagination invalide et permet une nouvelle tentative', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ total_pages: 0, results: [] }) }))
    await expect(getCatalogPage(false, 1, '')).rejects.toThrow('nombre de pages invalide')
    expect(await getCatalogPage(false, 1, '')).toEqual({ items: [], totalPages: 0 })
  })

  it('refuse une liste mal formée au lieu de la remplacer silencieusement', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ message: 'Réponse inattendue' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [{ id: 1, title: 'Film' }] }))
    await expect(getMovies()).rejects.toThrow('liste de titres invalide')
    expect(await getMovies()).toMatchObject([{ id: 1 }])
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
