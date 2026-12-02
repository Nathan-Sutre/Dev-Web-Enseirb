import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '')

export const useFavoritesStore = defineStore('favorites', () => {
  const records = ref([])
  const demoIds = ref([])
  const error = ref('')
  const pending = ref(false)
  const loadedToken = ref(null)

  const ids = computed(() => loadedToken.value
    ? records.value.map(({ tmdbId, type }) => favoriteKey(tmdbId, type === 'tv' ? 'series' : type))
    : demoIds.value)

  function favoriteKey(id, type) {
    return type === 'series' ? `series:${id}` : id
  }

  function has(id, type = 'movie') {
    return ids.value.includes(favoriteKey(id, type))
  }

  async function toggle(id, type = 'movie', accessToken = sessionStorage.getItem('seenflix:favorites-test-token')) {
    if (!accessToken) {
      const key = favoriteKey(id, type)
      demoIds.value = demoIds.value.includes(key)
        ? demoIds.value.filter((favorite) => favorite !== key)
        : [...demoIds.value, key]
      return
    }

    await runRequest(async () => {
      if (loadedToken.value !== accessToken) await fetchFavorites(accessToken)
      await saveToggle(id, type, accessToken)
    })
  }

  async function runRequest(request) {
    if (pending.value) return
    pending.value = true
    error.value = ''
    try {
      await request()
    } catch (cause) {
      error.value = cause.message
    } finally {
      pending.value = false
    }
  }

  async function saveToggle(id, type, accessToken) {
    const apiType = type === 'series' ? 'tv' : type
    const favorite = records.value.find(
      (record) => record.tmdbId === id && record.type === apiType,
    )

    if (favorite) {
      await removeFavorite(favorite, accessToken)
    } else {
      await addFavorite(id, type, accessToken)
    }
  }

  async function loadFavorites(accessToken = sessionStorage.getItem('seenflix:favorites-test-token')) {
    if (accessToken) await runRequest(() => fetchFavorites(accessToken))
  }

  async function fetchFavorites(accessToken) {
    const response = await fetch(`${apiUrl}/me/favorites`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Impossible de charger les favoris (HTTP ${response.status})`)
    }

    const favorites = await response.json()
    loadedToken.value = accessToken
    records.value = favorites
  }

  async function addFavorite(id, type, accessToken) {
    const apiType = type === 'series' ? 'tv' : type

    const response = await fetch(`${apiUrl}/me/favorites`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ tmdbId: id, type: apiType }),
    })

    if (!response.ok) {
      throw new Error(`Impossible d’ajouter le favori (HTTP ${response.status})`)
    }

    const favorite = await response.json()
    records.value.push(favorite)
  }

  async function removeFavorite(favorite, accessToken) {
    const response = await fetch(`${apiUrl}/me/favorites/${favorite.id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Impossible de retirer le favori (HTTP ${response.status})`)
    }

    records.value = records.value.filter((record) => record.id !== favorite.id)
  }

  return { ids, error, pending, has, toggle, loadFavorites }
})
