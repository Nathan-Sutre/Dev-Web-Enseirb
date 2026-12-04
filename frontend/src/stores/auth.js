import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '')

const accessTokenKey = 'seenflix:access-token'
const refreshTokenKey = 'seenflix:refresh-token'
const userKey = 'seenflix:user'

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref(sessionStorage.getItem(accessTokenKey))
  const refreshToken = ref(sessionStorage.getItem(refreshTokenKey))

  const storedUser = sessionStorage.getItem(userKey)
  const user = ref(storedUser ? JSON.parse(storedUser) : null)

  const isLoggedIn = computed(() => Boolean(accessToken.value && user.value))

  const error = ref('')
  const pending = ref(false)

  let refreshPromise = null

  // Gestion des requêtes, des erreurs et de l'état de chargement
  async function runRequest(request) {
    if (pending.value) return

    pending.value = true
    error.value = ''

    try {
      return await request()
    } catch (cause) {
      error.value = cause.message
      throw cause
    } finally {
      pending.value = false
    }
  }

  // Inscription d'un nouvel utilisateur
  async function register(email, password) {
    return runRequest(async () => {
      const response = await fetch(`${apiUrl}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Impossible de créer le compte')
      }

      return data
    })
  }

  // Connexion de l'utilisateur
  async function login(email, password) {
    return runRequest(async () => {
      const response = await fetch(`${apiUrl}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Identifiants incorrects')
      }

      accessToken.value = data.accessToken
      refreshToken.value = data.refreshToken
      user.value = { email }

      sessionStorage.setItem(accessTokenKey, data.accessToken)
      sessionStorage.setItem(refreshTokenKey, data.refreshToken)
      sessionStorage.setItem(userKey, JSON.stringify(user.value))

      return data
    })
  }

  // Déconnexion de l'utilisateur
  async function logout() {
    return runRequest(async () => {
      try {
        if (refreshToken.value) {
          await fetch(`${apiUrl}/auth/logout`, {
            method: 'POST',
            headers: {
              'x-refresh-token': refreshToken.value,
            },
          })
        }
      } finally {
        accessToken.value = null
        refreshToken.value = null
        user.value = null

        sessionStorage.removeItem(accessTokenKey)
        sessionStorage.removeItem(refreshTokenKey)
        sessionStorage.removeItem(userKey)
      }
    })
  }

  // Renouvellement du token d'accès
  async function refreshAccessToken() {
    if (!refreshToken.value) return false

    // Si un renouvellement est déjà en cours, on attend son résultat.
    if (refreshPromise) return refreshPromise
    const token = refreshToken.value
    refreshPromise = (async () => {
      const response = await fetch(`${apiUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          'x-refresh-token': token,
        },
      })

      const data = await response.json()
      if (refreshToken.value !== token) return false

      if (!response.ok) {
        accessToken.value = null
        refreshToken.value = null
        user.value = null

        sessionStorage.removeItem(accessTokenKey)
        sessionStorage.removeItem(refreshTokenKey)
        sessionStorage.removeItem(userKey)

        return false
      }

      accessToken.value = data.accessToken
      refreshToken.value = data.refreshToken

      sessionStorage.setItem(accessTokenKey, data.accessToken)
      sessionStorage.setItem(refreshTokenKey, data.refreshToken)

      return true
    })()

    try {
      return await refreshPromise
    } finally {
      refreshPromise = null
    }
  }

  // Requête authentifiée avec gestion du renouvellement du token
  async function authenticatedFetch(url, options = {}) {
    const account = user.value
    async function sendRequest() {
      return fetch(url, {
        ...options,
        headers: {
          ...options.headers,
          Authorization: `Bearer ${accessToken.value}`,
        },
      })
    }
    let response = await sendRequest()
    if (response.status === 401 && user.value === account) {
      const refreshed = await refreshAccessToken()
      if (!refreshed || user.value !== account) return response
      response = await sendRequest()
    }
    return response
  }

  // Modification du mot de passe
  async function changePassword(currentPassword, newPassword) {
    return runRequest(async () => {
      const response = await authenticatedFetch(`${apiUrl}/auth/password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || 'Impossible de modifier le mot de passe')
      }
      return data
    })
  }

  // Suppression du compte utilisateur
  async function deleteAccount(password) {
    return runRequest(async () => {
      const response = await authenticatedFetch(`${apiUrl}/auth/account`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || 'Impossible de supprimer le compte')
      }
      return data
    })
  }

  return {
    user,
    accessToken,
    isLoggedIn,
    error,
    pending,
    register,
    login,
    logout,
    refreshAccessToken,
    authenticatedFetch,
    changePassword,
    deleteAccount,
  }
})
