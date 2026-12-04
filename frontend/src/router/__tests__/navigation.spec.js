import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '../../App.vue'
import { createAppRouter } from '../index'

const movie = {
  id: 1, title: 'Interstellar', release_date: '2014-11-05',
  genre_ids: [878, 18], vote_average: 8.7, poster_path: '/poster.jpg',
  backdrop_path: '/backdrop.jpg', overview: 'Une expédition spatiale.',
}
const series = [
  { id: 1, name: 'Breaking Bad', first_air_date: '2008-01-20', genre_ids: [18] },
  { id: 2, name: 'Stranger Things', first_air_date: '2016-07-15', genre_ids: [10765] },
]
let seriesCatalog
let savedFavorites
let savedComments

beforeEach(() => {
  seriesCatalog = series
  savedFavorites = []
  savedComments = []
  sessionStorage.clear()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    const parsed = new URL(url)
    const path = parsed.pathname
    if (path === '/auth/login') {
      const { email, password } = JSON.parse(options.body)
      if (options.method !== 'POST' || email !== 'test@example.com' || password !== 'mot-de-passe-test') {
        return { ok: false, status: 401, json: async () => ({ message: 'Identifiants incorrects' }) }
      }
      return { ok: true, json: async () => ({
        accessToken: 'test-access-token',
        refreshToken: 'test-refresh-token',
      }) }
    }
    if (path === '/auth/logout' && options.method === 'POST' &&
        options.headers['x-refresh-token'] === 'test-refresh-token') {
      return { ok: true, status: 200 }
    }
    if (path.startsWith('/me/favorites')) {
      if (options.headers.Authorization !== 'Bearer test-access-token') {
        return { ok: false, status: 401 }
      }
      if (path === '/me/favorites/reviews') {
        return { ok: true, json: async () => ({
          comments: savedFavorites.filter((record) => record.comment)
            .sort((a, b) => b.commentCreatedAt.localeCompare(a.commentCreatedAt)),
        }) }
      }
      if (path.endsWith('/average')) {
        const rated = savedComments.map((review) => review.rating).filter(Number.isFinite)
        const total = rated.reduce((sum, rating) => sum + rating, 0)
        return { ok: true, json: async () => ({
          average: rated.length ? Math.round((total / rated.length) * 100) / 100 : null,
          count: rated.length,
        }) }
      }
      if (path.includes('/reviews/')) {
        return { ok: true, json: async () => ({ comments: savedComments }) }
      }
      if (path.endsWith('/comment')) {
        const favoriteId = Number(path.split('/').at(-2))
        const favorite = savedFavorites.find((record) => record.id === favoriteId)
        if (!favorite || !options.method || !['POST', 'PUT'].includes(options.method)) {
          return { ok: false, status: 404 }
        }
        Object.assign(favorite, JSON.parse(options.body))
        if (options.method === 'POST') favorite.commentCreatedAt = new Date().toISOString()
        return { ok: true, json: async () => ({ comment: favorite.comment, rating: favorite.rating }) }
      }
      if (options.method === 'POST') {
        const favorite = { id: savedFavorites.length + 1, ...JSON.parse(options.body) }
        savedFavorites.push(favorite)
        return { ok: true, json: async () => favorite }
      }
      if (options.method === 'DELETE') {
        savedFavorites = savedFavorites.filter((favorite) => path !== `/me/favorites/${favorite.id}`)
        return { ok: true }
      }
      return { ok: true, json: async () => [...savedFavorites] }
    }
    const data = {
      '/films': [movie],
      '/series': seriesCatalog,
      '/catalog/random': movie,
      '/films/random/10': [movie],
      '/series/random/10': series,
      '/genres/films': { genres: [{ id: 878, name: 'Science-fiction' }, { id: 18, name: 'Drame' }] },
      '/genres/series': { genres: [{ id: 18, name: 'Drame' }, { id: 10765, name: 'Science-fiction' }] },
      '/films/1': movie,
      '/series/1': series[0],
      '/series/2': series[1],
    }[path]
    const paged = parsed.searchParams.has('page') && (path === '/films' || path === '/series')
    const query = parsed.searchParams.get('q')
    const genreId = Number(parsed.searchParams.get('genreId'))
    const filtered = paged ? data.filter((item) =>
      (!query || (item.title || item.name).toLowerCase().includes(query.toLowerCase())) &&
      (!genreId || item.genre_ids?.includes(genreId)),
    ) : data
    const offset = (Number(parsed.searchParams.get('page')) - 1) * 20
    return {
      ok: data !== undefined,
      status: data === undefined ? 404 : 200,
      json: async () => paged ? {
        results: filtered.slice(offset, offset + 20),
        total_pages: Math.ceil(filtered.length / 20),
        total_results: filtered.length,
      } : data,
    }
  }))
})
afterEach(() => {
  delete HTMLDialogElement.prototype.showModal
  delete HTMLDialogElement.prototype.close
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

enableAutoUnmount(afterEach)

function restoreSession() {
  sessionStorage.setItem('seenflix:access-token', 'test-access-token')
  sessionStorage.setItem('seenflix:user', JSON.stringify({ email: 'test@example.com' }))
}

async function openPage(path) {
  const pinia = createPinia()
  const router = createAppRouter(pinia, createMemoryHistory())
  await router.push(path)
  const wrapper = mount(App, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return { router, wrapper }
}

async function submitLogin(wrapper) {
  await wrapper.get('input[name="email"]').setValue('test@example.com')
  await wrapper.get('input[name="password"]').setValue('mot-de-passe-test')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

async function follow(link) {
  await link.trigger('click')
  await flushPromises()
}

describe('navigation SeenFlix', () => {
  it('affiche une page 404 pour une route inconnue', async () => {
    const { router, wrapper } = await openPage('/page-inexistante')
    expect(router.currentRoute.value.name).toBe('not-found')
    expect(wrapper.get('main h1').text()).toBe('Page introuvable')
    expect(wrapper.get('.not-found-code').text()).toBe('404')
  })

  it('signale une erreur du backend au lieu de montrer un catalogue vide', async () => {
    fetch.mockResolvedValue({ ok: false, status: 502 })
    const { wrapper } = await openPage('/films')
    expect(wrapper.get('[role="alert"]').text()).toContain('502')
    expect(wrapper.find('.empty-state').exists()).toBe(false)
  })

  it('distingue une erreur réseau sur une fiche d’un titre introuvable', async () => {
    fetch.mockRejectedValue(new Error('Connexion au backend impossible'))
    const { wrapper } = await openPage('/films/1')
    expect(wrapper.get('[role="alert"]').text()).toContain('Connexion au backend impossible')
    expect(wrapper.find('.empty-state').exists()).toBe(false)
  })

  it('ne laisse pas une ancienne réponse écraser le catalogue après navigation', async () => {
    let resolveMovies
    fetch.mockImplementation((url) => new Promise((resolve) => {
      const path = new URL(url).pathname
      if (path === '/films') resolveMovies = resolve
      else if (path.startsWith('/genres/')) resolve({ ok: true, json: async () => ({
        genres: [{ id: 18, name: 'Drame' }, { id: path.endsWith('/films') ? 878 : 10765, name: 'Science-fiction' }],
      }) })
      else resolve({ ok: true, json: async () => ({ results: series, total_pages: 2 }) })
    }))
    const { router, wrapper } = await openPage('/films')
    expect(wrapper.get('[role="status"]').text()).toContain('Chargement')
    await router.push('/series')
    await flushPromises()
    resolveMovies({ ok: true, json: async () => ({ results: [movie], total_pages: 2 }) })
    await flushPromises()
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual([
      'Breaking Bad', 'Stranger Things',
    ])
  })

  it('conserve les sélections aléatoires lors de la navigation', async () => {
    const { router, wrapper } = await openPage('/home')
    const featured = wrapper.get('.hero-label').text()
    const cards = wrapper.findAll('.movie-card h3 a').map((link) => link.text())
    const randomCalls = () => fetch.mock.calls.filter(([url]) => new URL(url).pathname.includes('/random'))
    expect(randomCalls()).toHaveLength(3)

    await router.push('/films')
    await flushPromises()
    await router.push('/home')
    await flushPromises()

    expect(wrapper.get('.hero-label').text()).toBe(featured)
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(cards)
    expect(randomCalls()).toHaveLength(3)
  })

  it('affiche le texte d’introduction sur l’image du titre aléatoire', async () => {
    const { wrapper } = await openPage('/connexion')

    expect(wrapper.get('.auth-intro h1').text()).toBe('Au-delà des étoiles.Au cœur du cinéma.')
    expect(wrapper.get('.auth-intro').text()).toContain('Des histoires qui vous transportent.')
    expect(wrapper.get('.auth-intro').attributes('style')).toContain('backdrop.jpg')
  })

  it('ne recharge pas les listes de films et de séries quand on y revient', async () => {
    const { router, wrapper } = await openPage('/films')
    const films = wrapper.findAll('.movie-card h3 a').map((link) => link.text())
    await router.push('/series')
    await flushPromises()
    const seriesTitles = wrapper.findAll('.movie-card h3 a').map((link) => link.text())
    const listCalls = () => fetch.mock.calls.filter(([url]) => ['/films', '/series'].includes(new URL(url).pathname))
    const initialCalls = listCalls().length

    await router.push('/films')
    await flushPromises()
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(films)
    await router.push('/series')
    await flushPromises()
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(seriesTitles)
    expect(listCalls()).toHaveLength(initialCalls)
  })

  it('navigue entre les pages et lance la recherche sur la première page', async () => {
    seriesCatalog = Array.from({ length: 21 }, (_, index) => ({
      id: index + 1,
      name: `Saga test ${index + 1}`,
    }))
    const { wrapper } = await openPage('/series')
    await wrapper.get('input[type="search"]').setValue('Saga test')
    await flushPromises()
    const pagination = wrapper.get('[aria-label="Pagination"]')
    expect(pagination.text()).toContain('Page 1 sur 2')
    await pagination.get('button:last-child').trigger('click')
    await flushPromises()
    expect(pagination.text()).toContain('Page 2 sur 2')
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual([
      'Saga test 19', 'Saga test 20', 'Saga test 21',
    ])
    expect(fetch.mock.calls.some(([url]) => {
      const parsed = new URL(url)
      return parsed.pathname === '/series' && parsed.searchParams.get('page') === '2'
    })).toBe(true)

    await wrapper.get('input[type="search"]').setValue('Saga test 21')
    await flushPromises()
    expect(wrapper.find('[aria-label="Pagination"]').exists()).toBe(false)
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(['Saga test 21'])
    expect(fetch.mock.calls.some(([url]) => {
      const parsed = new URL(url)
      return parsed.pathname === '/series' && parsed.searchParams.get('page') === '1' && parsed.searchParams.get('q') === 'Saga test 21'
    })).toBe(true)
  })

  it('remplit les pages filtrées par genre seul ou combiné à une recherche', async () => {
    seriesCatalog = Array.from({ length: 83 }, (_, index) => ({
      id: index + 1,
      name: `Saga genre ${index + 1}`,
      genre_ids: [index % 2 === 0 ? 18 : 10765],
    }))
    const { wrapper } = await openPage('/series')
    const next = () => wrapper.get('[aria-label="Pagination"] button:last-child')
    const titles = () => wrapper.findAll('.movie-card h3 a').map((link) => link.text())

    const chooseGenre = (label) => follow(wrapper.findAll('[aria-label="Genres"] button')
      .find((button) => button.text() === label))

    await chooseGenre('Science-fiction')
    await follow(next())
    await chooseGenre('Drame')
    expect(wrapper.get('[aria-label="Pagination"]').text()).toContain('Page 1 sur 3')
    expect(titles()).toEqual(Array.from({ length: 18 }, (_, index) => `Saga genre ${index * 2 + 1}`))
    await follow(next())
    const secondPage = Array.from({ length: 18 }, (_, index) => `Saga genre ${index * 2 + 37}`)
    expect(titles()).toEqual(secondPage)

    await wrapper.get('input[type="search"]').setValue('Saga genre')
    await flushPromises()
    expect(wrapper.get('[aria-label="Pagination"]').text()).toContain('Page 1 sur 3')
    expect(titles()).toHaveLength(18)
    await follow(next())
    expect(titles()).toEqual(secondPage)
    await follow(next())
    expect(titles()).toEqual(['Saga genre 73', 'Saga genre 75', 'Saga genre 77', 'Saga genre 79', 'Saga genre 81', 'Saga genre 83'])
  })

  it('combine le type et la recherche dans Découvrir et ouvre la bonne fiche de série', async () => {
    const { router, wrapper } = await openPage('/home')
    expect(wrapper.get('.movie-card h3 a[href="/films/1"]').text()).toBe('Interstellar')
    expect(wrapper.get('.movie-card h3 a[href="/series/1"]').text()).toBe('Breaking Bad')

    const buttons = wrapper.findAll('.catalog-toolbar button')
    await buttons.find((button) => button.text() === 'Série').trigger('click')
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual([
      'Breaking Bad', 'Stranger Things',
    ])

    const search = wrapper.get('.catalog input[type="search"]')
    await search.setValue('Stranger')
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(['Stranger Things'])
    await search.setValue('Interstellar')
    expect(wrapper.find('.movie-card').exists()).toBe(false)
    await wrapper.get('.empty-state button').trigger('click')
    expect(search.element.value).toBe('')
    expect(wrapper.find('.movie-card h3 a[href="/films/1"]').exists()).toBe(true)

    await follow(wrapper.get('.movie-card h3 a[href="/series/1"]'))
    expect(router.currentRoute.value.path).toBe('/series/1')
  })

  it('filtre les films par genre secondaire et affiche ce genre dans leur fiche', async () => {
    const { wrapper } = await openPage('/films')
    expect(wrapper.get('.movie-card:has(a[href="/films/1"]) .movie-meta').text())
      .toContain('Science-fiction, Drame')

    const drama = wrapper.findAll('[aria-label="Genres"] button').find((button) => button.text() === 'Drame')
    await follow(drama)
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(['Interstellar'])
    expect(fetch.mock.calls.some(([url]) => {
      const request = new URL(url)
      return request.pathname === '/films' && request.searchParams.get('genreId') === '18'
    })).toBe(true)

    await follow(wrapper.get('.movie-card h3 a[href="/films/1"]'))
    expect(wrapper.get('.detail-content .movie-meta').text()).toContain('Science-fiction, Drame')
  })

  it('ouvre le formulaire de connexion en gardant une seule barre de navigation', async () => {
    const { router, wrapper } = await openPage('/home')
    expect(wrapper.get('.auth-buttons a[href="/inscription"]').text()).toBe("S'inscrire")
    expect(wrapper.find('.account-toggle').exists()).toBe(false)

    await follow(wrapper.get('.auth-buttons a[href="/connexion"]'))
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/connexion'))
    await flushPromises()

    await submitLogin(wrapper)
    expect(router.currentRoute.value.path).toBe('/profile')
    expect(wrapper.get('main').text()).toContain('test@example.com')
    expect(wrapper.findAll('header.site-header')).toHaveLength(1)
    expect(wrapper.find('.auth-buttons a[href="/connexion"]').exists()).toBe(false)

    await wrapper.get('.account-toggle').trigger('click')
    expect(wrapper.get('.account-toggle').attributes('aria-expanded')).toBe('true')
    await wrapper.get('.account-toggle').trigger('keydown', { key: 'Escape' })
    expect(wrapper.get('.account-links').isVisible()).toBe(false)

    await wrapper.get('.account-toggle').trigger('click')
    await follow(wrapper.get('.account-links a[href="/comments"]'))
    expect(router.currentRoute.value.path).toBe('/comments')
    expect(wrapper.get('main h1').text()).toBe('Mes avis')
    expect(wrapper.get('.account-links').isVisible()).toBe(false)

    await wrapper.get('.account-toggle').trigger('click')
    await follow(wrapper.get('.account-links a[href="/profile"]'))
    expect(router.currentRoute.value.path).toBe('/profile')

    await wrapper.get('.account-toggle').trigger('click')
    await follow(wrapper.get('.account-links button'))
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/logout$/),
      { method: 'POST', headers: { 'x-refresh-token': 'test-refresh-token' } },
    )
    expect(router.currentRoute.value.path).toBe('/home')
    expect(wrapper.find('.auth-buttons a[href="/connexion"]').exists()).toBe(true)
    expect(wrapper.find('.account-toggle').exists()).toBe(false)

    const reopened = await openPage('/profile')
    expect(reopened.router.currentRoute.value.path).toBe('/connexion')
  })

  it('redirige les visiteurs vers la connexion et conserve la session après rechargement', async () => {
    const { router, wrapper } = await openPage('/comments')
    expect(router.currentRoute.value.path).toBe('/connexion')

    await submitLogin(wrapper)
    expect(router.currentRoute.value.path).toBe('/comments')

    const reopened = await openPage('/profile')
    expect(reopened.router.currentRoute.value.path).toBe('/profile')
    expect(reopened.wrapper.get('main').text()).toContain('test@example.com')
  })

  it('redirige la racine vers l’accueil et ouvre la fiche du film en vedette', async () => {
    const { router, wrapper } = await openPage('/')
    expect(router.currentRoute.value.path).toBe('/home')
    expect(wrapper.get('nav a[aria-current="page"]').text()).toBe('Découvrir')

    await follow(wrapper.get('.hero a[href="/films/1"]'))
    expect(router.currentRoute.value.path).toBe('/films/1')
    expect(wrapper.get('dialog[open] h1').text()).toBe('Interstellar')
    expect(wrapper.get('nav a[href="/films"]').classes()).toContain('router-link-active')
    expect(wrapper.find('.movie-card').exists()).toBe(true)
    await wrapper.get('dialog').trigger('cancel')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/home'))
    expect(wrapper.find('dialog').exists()).toBe(false)
  })

  it('enregistre un favori hors catalogue et le recharge avec la session', async () => {
    restoreSession()
    const { router, wrapper } = await openPage('/films')
    expect(wrapper.get('main h1').text()).toBe('Films.')
    await wrapper.get('button[aria-label="Ajouter Interstellar à ma liste"]').trigger('click')

    await flushPromises()
    expect(savedFavorites).toEqual([{ id: 1, tmdbId: 1, type: 'movie' }])
    const reopened = await openPage('/favorite')
    expect(reopened.wrapper.get('.movie-card h3').text()).toBe('Interstellar')

    await follow(wrapper.get('nav a[href="/favorite"]'))
    expect(router.currentRoute.value.path).toBe('/favorite')
    expect(wrapper.findAll('.movie-card')).toHaveLength(1)
    await follow(wrapper.get('.movie-card h3 a'))
    expect(router.currentRoute.value.path).toBe('/films/1')
    expect(wrapper.get('dialog[open] h1').text()).toBe('Interstellar')

    await wrapper.get('dialog button[aria-pressed="true"]').trigger('click')
    await follow(wrapper.get('nav a[href="/favorite"]'))
    expect(savedFavorites).toEqual([])
    expect(wrapper.find('.movie-card').exists()).toBe(false)
    expect(wrapper.get('main a[href="/films"]').text()).toBe('Voir tous les films')
  })

  it('permet de créer et modifier un commentaire depuis les favoris avec le jeton utilisateur', async () => {
    restoreSession()
    savedFavorites = [{ id: 1, tmdbId: 1, type: 'movie', comment: null }]
    const { router, wrapper } = await openPage('/favorite')

    const commentButton = wrapper.get('button[aria-label="Ajouter un commentaire pour Interstellar"]')
    await commentButton.trigger('click')
    const textarea = wrapper.get('#comment-message')
    await textarea.setValue('Très bon film')
    await wrapper.get('#comment-rating').setValue('5')
    await wrapper.get('.comment-form button[type="submit"]').trigger('submit')
    await flushPromises()

    expect(savedFavorites[0].comment).toBe('Très bon film')
    expect(savedFavorites[0].rating).toBe(5)
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/me\/favorites\/1\/comment$/),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer test-access-token' }),
        body: JSON.stringify({ comment: 'Très bon film', rating: 5 }),
      }),
    )
    expect(wrapper.get('.movie-card').text()).not.toContain('Très bon film')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)

    await wrapper.get('button[aria-label="Modifier le commentaire pour Interstellar"]').trigger('click')
    expect(wrapper.get('#comment-message').element.value).toBe('Très bon film')
    expect(wrapper.get('#comment-rating').element.value).toBe('5')
    await wrapper.get('#comment-message').setValue('Excellent')
    await wrapper.get('#comment-rating').setValue('4')
    await wrapper.get('.comment-form button[type="submit"]').trigger('submit')
    await flushPromises()

    expect(savedFavorites[0].comment).toBe('Excellent')
    expect(savedFavorites[0].rating).toBe(4)
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/me\/favorites\/1\/comment$/),
      expect.objectContaining({ method: 'PUT' }),
    )
    await router.push('/comments')
    await flushPromises()
    expect(wrapper.get('.review-list').text()).toContain('Excellent')
    expect(wrapper.get('.review-list').text()).toContain('4/5')
  })

  it('ne montre le commentaire d’une série favorite qu’à l’ouverture de son avis', async () => {
    restoreSession()
    savedFavorites = [{ id: 1, tmdbId: 1, type: 'tv', comment: 'Excellente série', rating: 4 }]
    const { wrapper } = await openPage('/favorite')

    expect(wrapper.get('.movie-card').text()).not.toContain('Excellente série')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    await wrapper.get('button[aria-label="Modifier le commentaire pour Breaking Bad"]').trigger('click')
    expect(wrapper.get('#comment-message').element.value).toBe('Excellente série')
    expect(wrapper.get('#comment-rating').element.value).toBe('4')
    await wrapper.get('button[aria-label="Fermer"]').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('affiche mes avis de films et séries du plus récent au plus ancien', async () => {
    restoreSession()
    savedFavorites = [
      { id: 1, tmdbId: 1, type: 'movie', comment: 'Ancien film', rating: 4, commentCreatedAt: '2026-01-01T10:00:00.000Z' },
      { id: 2, tmdbId: 1, type: 'tv', comment: 'Série récente', rating: 5, commentCreatedAt: '2026-02-01T10:00:00.000Z' },
      { id: 3, tmdbId: 2, type: 'tv', comment: null },
    ]
    const { wrapper } = await openPage('/comments')
    const entries = wrapper.findAll('.review-list li')
    expect(entries).toHaveLength(2)
    expect(entries.map((entry) => entry.get('h2').text())).toEqual(['Breaking Bad', 'Interstellar'])
    expect(entries[0].text()).toContain('Série récente')
    expect(entries[0].text()).toContain('5/5')
    expect(entries[0].get('a').attributes('href')).toBe('/series/1')
    expect(entries[1].get('a').attributes('href')).toBe('/films/1')
    expect(entries[0].get('time').attributes('datetime')).toBe('2026-02-01T10:00:00.000Z')
  })

  it('indique une liste d’avis vide et signale les erreurs de chargement', async () => {
    restoreSession()
    const empty = await openPage('/comments')
    expect(empty.wrapper.text()).toContain('Vous n’avez pas encore publié d’avis.')
    fetch.mockResolvedValue({ ok: false, status: 503 })
    const failed = await openPage('/comments')
    expect(failed.wrapper.findAll('[role="alert"]').some((alert) => alert.text().includes('503'))).toBe(true)
    expect(failed.wrapper.text()).not.toContain('Vous n’avez pas encore publié d’avis.')
  })

  it('conserve un avis visible si son titre ne peut pas être chargé', async () => {
    restoreSession()
    savedFavorites = [{
      id: 1, tmdbId: 999, type: 'movie', comment: 'Avis conservé', rating: null,
      commentCreatedAt: '2026-01-01T10:00:00.000Z',
    }]
    const { wrapper } = await openPage('/comments')
    expect(wrapper.get('.review-list').text()).toContain('Avis conservé')
    expect(wrapper.get('.review-list').text()).toContain('Film n° 999')
    expect(wrapper.get('.review-list [role="alert"]').text()).toContain('Impossible de charger le titre')
  })

  it('affiche les avis sans attendre le chargement des titres', async () => {
    restoreSession()
    savedFavorites = [{
      id: 1, tmdbId: 888, type: 'movie', comment: 'Avis disponible', rating: 5,
      commentCreatedAt: '2026-01-01T10:00:00.000Z',
    }]
    const originalFetch = fetch.getMockImplementation()
    let resolveMedia
    fetch.mockImplementation((url, options) => {
      if (new URL(url).pathname === '/films/888') {
        return new Promise((resolve) => { resolveMedia = resolve })
      }
      return originalFetch(url, options)
    })
    const { wrapper } = await openPage('/comments')
    expect(wrapper.get('.review-list').text()).toContain('Avis disponible')
    expect(wrapper.get('.review-list').text()).toContain('Chargement du titre')
    resolveMedia({ ok: false, status: 404 })
    await flushPromises()
    expect(wrapper.get('.review-list [role="alert"]').text()).toContain('Impossible de charger le titre')
  })

  it('affiche le bouton de commentaire hors favoris uniquement pour les titres favoris', async () => {
    restoreSession()
    savedFavorites = [{ id: 1, tmdbId: 1, type: 'movie', comment: null }]
    const { router, wrapper } = await openPage('/home')

    await wrapper.get('button[aria-label="Ajouter un commentaire pour Interstellar"]').trigger('click')
    await wrapper.get('#comment-message').setValue('Très bon film')
    await wrapper.get('#comment-rating').setValue('5')
    await wrapper.get('.comment-form button[type="submit"]').trigger('submit')
    await flushPromises()
    expect(savedFavorites[0].comment).toBe('Très bon film')
    expect(wrapper.find('button[aria-label="Modifier le commentaire pour Interstellar"]').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="Ajouter un commentaire pour Breaking Bad"]').exists()).toBe(false)
    expect(wrapper.get('.movie-card').text()).not.toContain('Très bon film')

    await wrapper.get('button[aria-label="Retirer Interstellar de ma liste"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('button[aria-label="Modifier le commentaire pour Interstellar"]').exists()).toBe(false)

    await wrapper.get('button[aria-label="Ajouter Breaking Bad à ma liste"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('button[aria-label="Ajouter un commentaire pour Breaking Bad"]').exists()).toBe(true)

    await router.push('/series')
    await flushPromises()
    expect(wrapper.find('button[aria-label="Ajouter un commentaire pour Breaking Bad"]').exists()).toBe(true)
    await router.push('/films')
    await flushPromises()
    expect(wrapper.find('button[aria-label="Ajouter un commentaire pour Interstellar"]').exists()).toBe(false)
  })

  it('filtre les films et les séries favoris qui partagent un identifiant', async () => {
    restoreSession()
    const { router, wrapper } = await openPage('/home')
    await wrapper.get('button[aria-label="Ajouter Interstellar à ma liste"]').trigger('click')
    await follow(wrapper.get('.movie-card h3 a[href="/series/1"]'))
    await wrapper.get('dialog button[aria-pressed="false"]').trigger('click')
    await flushPromises()
    expect(savedFavorites.map(({ type }) => type)).toEqual(['movie', 'tv'])
    await follow(wrapper.get('nav a[href="/favorite"]'))
    expect(router.currentRoute.value.path).toBe('/favorite')
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(['Interstellar', 'Breaking Bad'])

    const types = wrapper.findAll('[aria-label="Type de contenu"] button')
    await types.find((button) => button.text() === 'Série').trigger('click')
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(['Breaking Bad'])
    await wrapper.get('button[aria-label="Retirer Breaking Bad de ma liste"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.movie-card').exists()).toBe(false)
    await types.find((button) => button.text() === 'Film').trigger('click')
    expect(wrapper.findAll('.movie-card h3 a').map((link) => link.text())).toEqual(['Interstellar'])
  })

  it('garde la carte restante affichée pendant le retrait d’un favori', async () => {
    restoreSession()
    savedFavorites = [
      { id: 1, tmdbId: 1, type: 'movie' },
      { id: 2, tmdbId: 1, type: 'tv' },
    ]
    const { wrapper } = await openPage('/favorite')
    const remainingCard = wrapper.findAll('.movie-card')[1].element
    const fetchResponse = fetch.getMockImplementation()
    let finishDelete
    fetch.mockImplementation((url, options) => options?.method === 'DELETE'
      ? new Promise((resolve) => {
        finishDelete = () => resolve(fetchResponse(url, options))
      })
      : fetchResponse(url, options),
    )

    await wrapper.get('button[aria-label="Retirer Interstellar de ma liste"]').trigger('click')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.findAll('.movie-card')[1].element).toBe(remainingCard)

    finishDelete()
    await flushPromises()
    expect(wrapper.findAll('.movie-card')).toHaveLength(1)
    expect(wrapper.get('.movie-card').element).toBe(remainingCard)
    expect(wrapper.get('.movie-card h3').text()).toBe('Breaking Bad')
  })

  it('affiche une fiche de série en accès direct et signale un identifiant inconnu', async () => {
    const { router, wrapper } = await openPage('/series/1')
    expect(wrapper.get('main h1').text()).toBe('Breaking Bad')

    await follow(wrapper.get('nav a[href="/series"]'))
    expect(router.currentRoute.value.path).toBe('/series')
    await follow(wrapper.get('.movie-card h3 a[href="/series/2"]'))
    expect(router.currentRoute.value.path).toBe('/series/2')
    expect(wrapper.get('dialog[open] h1').text()).toBe('Stranger Things')

    await router.push('/series/inconnue')
    await flushPromises()
    expect(wrapper.get('main h1').text()).toBe('Série introuvable')
  })

  it('réserve la lecture des commentaires aux utilisateurs authentifiés', async () => {
    const anonymous = await openPage('/films/1')
    expect(anonymous.wrapper.get('.reviews-section').text()).toContain(
      'Connectez-vous pour consulter les commentaires.',
    )
    expect(fetch.mock.calls.some(([url]) => new URL(url).pathname.includes('/reviews/'))).toBe(false)

    restoreSession()
    savedComments = [
      { comment: 'À voir absolument', rating: 5, createdAt: '2026-12-02 12:00:00' },
      { comment: 'Très bon film', rating: 4, createdAt: '2026-12-01 12:00:00' },
    ]
    const authenticated = await openPage('/films/1')
    expect(authenticated.wrapper.findAll('.review-list li')).toHaveLength(2)
    expect(authenticated.wrapper.get('.reviews-section').text()).toContain('À voir absolument')
    expect(authenticated.wrapper.get('.reviews-section').text()).toContain('4/5')
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/me\/favorites\/reviews\/movie\/1$/),
      expect.objectContaining({
        cache: 'no-store',
        headers: expect.objectContaining({ Authorization: 'Bearer test-access-token' }),
      }),
    )
  })
})
