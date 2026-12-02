import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAuthStore } from './auth'

const favoritesUrl = `${(import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '')}/me/favorites`

export const useFavoritesStore = defineStore('favorites', () => {
  const auth = useAuthStore()
  const records = ref([])
  const error = ref('')
  const showLoginNotice = ref(false)
  const pending = ref(false)
  const loaded = ref(false)
  const loading = computed(() => pending.value && !loaded.value)
  const account = computed(() => auth.isLoggedIn ? auth.user : null)

  const ids = computed(() => records.value.map(({ tmdbId, type }) =>
    favoriteKey(tmdbId, type === 'tv' ? 'series' : type),
  ))

  function favoriteKey(id, type) {
    return type === 'series' ? `series:${id}` : id
  }

  function has(id, type = 'movie') {
    return ids.value.includes(favoriteKey(id, type))
  }

  async function runRequest(request) {
    if (pending.value) return
    const user = account.value
    pending.value = true
    error.value = ''
    try {
      await request(user)
    } catch (cause) {
      if (account.value === user) error.value = cause.message
    } finally {
      if (account.value === user) pending.value = false
    }
  }

  async function fetchFavorites(user) {
    const response = await auth.authenticatedFetch(favoritesUrl, { cache: 'no-store' })
    if (!response.ok) {
      throw new Error(`Impossible de charger les favoris (HTTP ${response.status})`)
    }

    const favorites = await response.json()
    if (account.value === user) {
      records.value = favorites
      loaded.value = true
    }
  }

  async function toggle(id, type = 'movie') {
    if (!account.value) {
      showLoginNotice.value = true
      return
    }

    await runRequest(async (user) => {
      if (!loaded.value) await fetchFavorites(user)
      if (account.value !== user) return

      const apiType = type === 'series' ? 'tv' : type
      const favorite = records.value.find(
        (record) => record.tmdbId === id && record.type === apiType,
      )

      if (favorite) {
        const response = await auth.authenticatedFetch(`${favoritesUrl}/${favorite.id}`, {
          method: 'DELETE',
        })
        if (!response.ok) {
          throw new Error(`Impossible de retirer le favori (HTTP ${response.status})`)
        }
        if (account.value === user) {
          records.value = records.value.filter((record) => record.id !== favorite.id)
        }
      } else {
        const response = await auth.authenticatedFetch(favoritesUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tmdbId: id, type: apiType }),
        })
        if (!response.ok) {
          throw new Error(`Impossible d’ajouter le favori (HTTP ${response.status})`)
        }
        const added = await response.json()
        if (account.value === user) records.value.push(added)
      }
    })
  }

  watch(account, (user) => {
    records.value = []
    error.value = ''
    showLoginNotice.value = false
    pending.value = false
    loaded.value = false
    if (user) void runRequest(fetchFavorites)
  }, { immediate: true, flush: 'sync' })

  return { ids, error, showLoginNotice, pending, loading, has, toggle }
})
