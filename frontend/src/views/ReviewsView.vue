<script setup>
import { ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { getMedia } from '../data/catalog'
import { useAuthStore } from '../stores/auth'

const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '')
const auth = useAuthStore()
const reviews = ref([])
const loading = ref(true)
const error = ref('')
const dateFormatter = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

watch(() => auth.user, async (user, _, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  reviews.value = []
  error.value = ''
  loading.value = Boolean(user)
  if (!user) return

  try {
    const response = await auth.authenticatedFetch(`${apiUrl}/me/favorites/reviews`, { cache: 'no-store' })
    if (!response.ok) throw new Error(`Impossible de charger vos avis (HTTP ${response.status}).`)
    const data = await response.json()
    if (!Array.isArray(data?.comments) || data.comments.some((review) =>
      !Number.isSafeInteger(review?.id) || !Number.isSafeInteger(review.tmdbId) ||
      !['movie', 'tv'].includes(review.type) || typeof review.comment !== 'string' ||
      typeof review.commentCreatedAt !== 'string' || Number.isNaN(Date.parse(review.commentCreatedAt)),
    )) {
      throw new Error('Le serveur a renvoyé une liste d’avis invalide.')
    }

    if (!active) return
    reviews.value = data.comments.map((review) => ({ ...review, mediaLoading: true }))
    void Promise.all(data.comments.map(async (review, index) => {
      try {
        const media = await getMedia(review.tmdbId, review.type === 'tv')
        if (active) reviews.value[index].title = media.title
      } catch (cause) {
        if (active) reviews.value[index].mediaError = cause.message
      } finally {
        if (active) reviews.value[index].mediaLoading = false
      }
    }))
  } catch (cause) {
    if (active) error.value = cause.message
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <section class="catalog" aria-labelledby="reviews-title">
    <h1 id="reviews-title">Mes avis</h1>
    <p v-if="loading" role="status">Chargement de vos avis…</p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!reviews.length">Vous n’avez pas encore publié d’avis.</p>
    <ul v-else class="review-list">
      <li v-for="review in reviews" :key="review.id">
        <h2>
          <RouterLink :to="{ name: review.type === 'tv' ? 'serie-detail' : 'film-detail', params: { id: review.tmdbId } }">
            {{ review.title || (review.mediaLoading ? 'Chargement du titre…' : `${review.type === 'tv' ? 'Série' : 'Film'} n° ${review.tmdbId}`) }}
          </RouterLink>
        </h2>
        <p v-if="review.mediaError" role="alert">Impossible de charger le titre : {{ review.mediaError }}</p>
        <time :datetime="review.commentCreatedAt">{{ dateFormatter.format(new Date(review.commentCreatedAt)) }}</time>
        <strong>★ {{ review.rating ?? '—' }}/5</strong>
        <p class="review-comment">{{ review.comment }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.review-list {
  display: grid;
  gap: 12px;
  max-width: 860px;
  margin: 24px 0 0;
  padding: 0;
  list-style: none;
}

.review-list li {
  padding: 16px;
  border: 1px solid #393c43;
  border-radius: 8px;
  background: #1b1d22;
}

.review-list h2 {
  margin: 0 0 8px;
  font-size: 18px;
}

.review-list h2 a:hover {
  color: #d8f378;
}

.review-list time {
  margin-right: 14px;
  color: #a4a7ae;
  font-size: 12px;
}

.review-list strong {
  color: #d8f378;
  font-size: 12px;
}

.review-comment {
  margin: 9px 0 0;
  color: #c4c6cb;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
}
</style>
