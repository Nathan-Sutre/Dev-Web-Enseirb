<script setup>
import { ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { getMedia } from '../data/catalog'
import { useAuthStore } from '../stores/auth'
import { useFavoritesStore } from '../stores/favorites'

const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '')
const props = defineProps({
  id: { type: String, required: true },
  isSeries: Boolean,
  inDialog: Boolean,
})

const favorites = useFavoritesStore()
const auth = useAuthStore()
const item = ref(null)
const loading = ref(true)
const error = ref('')
const reviews = ref([])
const reviewsLoading = ref(false)
const reviewsError = ref('')
const ratingAverage = ref(null)

async function loadReviews(id, isSeries, active) {
  try {
    const type = isSeries ? 'tv' : 'movie'
    const reviewsUrl = `${apiUrl}/me/favorites/reviews/${type}/${encodeURIComponent(id)}`
    const [reviewsResponse, averageResponse] = await Promise.all([
      auth.authenticatedFetch(reviewsUrl, { cache: 'no-store' }),
      auth.authenticatedFetch(`${reviewsUrl}/average`, { cache: 'no-store' }),
    ])
    if (!reviewsResponse.ok) {
      throw new Error(`Impossible de charger les commentaires (HTTP ${reviewsResponse.status}).`)
    }
    if (!averageResponse.ok) {
      throw new Error(`Impossible de charger la moyenne des avis (HTTP ${averageResponse.status}).`)
    }

    const [data, average] = await Promise.all([reviewsResponse.json(), averageResponse.json()])
    if (!Array.isArray(data?.comments)) {
      throw new Error('Le serveur a renvoyé une liste de commentaires invalide.')
    }
    if (!Number.isSafeInteger(average?.count) || !(average.average === null || Number.isFinite(average.average))) {
      throw new Error('Le serveur a renvoyé une moyenne des avis invalide.')
    }
    if (active) {
      reviews.value = data.comments
      ratingAverage.value = average
    }
  } catch (cause) {
    if (active) reviewsError.value = cause.message
  } finally {
    if (active) reviewsLoading.value = false
  }
}

watch(() => [props.id, props.isSeries, auth.isLoggedIn], async ([id, isSeries, isLoggedIn], _, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  loading.value = true
  error.value = ''
  item.value = null
  reviews.value = []
  ratingAverage.value = null
  reviewsError.value = ''
  reviewsLoading.value = isLoggedIn
  if (isLoggedIn) void loadReviews(id, isSeries, active)

  try {
    const media = await getMedia(id, isSeries)
    if (active) item.value = media
  } catch (cause) {
    if (active && cause.status !== 404) error.value = cause.message
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <section class="catalog detail-page" :class="{ 'detail-in-dialog': inDialog }">
    <RouterLink v-if="!inDialog" class="secondary-button" :to="{ name: isSeries ? 'series' : 'films' }">
      {{ isSeries ? '← Toutes les séries' : '← Tous les films' }}
    </RouterLink>

    <p v-if="loading" role="status">Chargement de la fiche…</p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <template v-else-if="item">
      <div class="media-detail">
        <img v-if="item.poster" :src="`https://image.tmdb.org/t/p/w500/${item.poster}`" :alt="`Affiche de ${item.title}`">
        <div class="detail-content">
          <p class="eyebrow">{{ isSeries ? 'LA SÉRIE' : 'LE FILM' }}</p>
          <h1 id="detail-title">{{ item.title }}</h1>
          <p class="movie-meta">{{ item.year }} · {{ item.genres.join(', ') || 'Genre non renseigné' }}<template v-if="item.duration"> · {{ item.duration }}</template> · ★ {{ item.score }}</p>
          <p class="detail-description">{{ item.description }}</p>
          <button class="primary-button" :aria-pressed="favorites.has(item.id, item.type)" :disabled="favorites.pending" @click="favorites.toggle(item.id, item.type)">
            {{ favorites.has(item.id, item.type) ? '✓ Dans ma liste' : '+ Ajouter à ma liste' }}
          </button>
          <small>Données TMDB : aucune lecture vidéo disponible.</small>
        </div>
      </div>
      <section class="reviews-section" aria-labelledby="reviews-title">
        <h2 id="reviews-title">Commentaires des membres</h2>
        <p v-if="ratingAverage?.count" class="rating-average">
          Moyenne : ★ {{ ratingAverage.average.toFixed(1) }}/5 ({{ ratingAverage.count }} avis noté{{ ratingAverage.count > 1 ? 's' : '' }})
        </p>
        <p v-if="!auth.isLoggedIn">
          <RouterLink :to="{ name: 'connexion' }">Connectez-vous pour consulter les commentaires.</RouterLink>
        </p>
        <p v-else-if="reviewsLoading" role="status">Chargement des commentaires…</p>
        <p v-else-if="reviewsError" role="alert">{{ reviewsError }}</p>
        <p v-else-if="!reviews.length">Aucun commentaire pour le moment.</p>
        <ul v-else class="review-list">
          <li v-for="(review, index) in reviews" :key="`${review.createdAt}-${index}`">
            <strong>★ {{ review.rating ?? '—' }}/5</strong>
            <p>{{ review.comment }}</p>
          </li>
        </ul>
      </section>
    </template>
    <div v-else class="empty-state">
      <h1 id="detail-title">{{ isSeries ? 'Série introuvable' : 'Film introuvable' }}</h1>
      <p>Cette fiche n’existe pas dans le catalogue.</p>
    </div>
  </section>
</template>

<style scoped>
.detail-page > a {
  display: inline-block;
}

.media-detail {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  max-width: 860px;
  margin: 24px auto 0;
  overflow: hidden;
  border: 1px solid #393c43;
  border-radius: 14px;
  background: #1b1d22;
}

.media-detail > img {
  width: 100%;
  aspect-ratio: 2 / 3;
  object-fit: cover;
}

.detail-in-dialog {
  padding: 0;
}

.detail-in-dialog .media-detail {
  max-width: none;
  margin: 0;
  border: 0;
  border-radius: 0;
}

.detail-in-dialog > p {
  padding: 0 24px 24px;
}

.detail-content {
  align-self: center;
  padding: clamp(24px, 4vw, 42px);
}

.detail-description {
  margin: 22px 0;
  color: #b5b8be;
  font-size: 14px;
  line-height: 1.8;
}

.reviews-section {
  max-width: 860px;
  margin: 42px auto 0;
}

.reviews-section h2 {
  margin-bottom: 18px;
  font-size: 22px;
}

.reviews-section > p {
  color: #a4a7ae;
  font-size: 13px;
}

.reviews-section a {
  color: #d8f378;
  text-decoration: underline;
}

.reviews-section .rating-average {
  margin: -8px 0 18px;
  color: #d8f378;
  font-size: 14px;
  font-weight: 600;
}

.review-list {
  display: grid;
  gap: 12px;
  padding: 0;
  list-style: none;
}

.review-list li {
  padding: 16px;
  border: 1px solid #393c43;
  border-radius: 8px;
  background: #1b1d22;
}

.review-list strong {
  color: #d8f378;
  font-size: 12px;
}

.review-list p {
  margin: 9px 0 0;
  color: #c4c6cb;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.detail-content small {
  display: block;
  margin-top: 20px;
  color: #92969f;
  font-size: 11px;
  line-height: 1.5;
}

@media (max-width: 600px) {
  .media-detail {
    grid-template-columns: 1fr;
  }

  .media-detail > img {
    width: min(100%, 220px);
    margin: 24px auto 0;
    border-radius: 9px;
  }
}
</style>
