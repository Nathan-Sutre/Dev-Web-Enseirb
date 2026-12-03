<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import CatalogFilters from './CatalogFilters.vue'
import { getCatalog, getDisplayCatalogPage, getGenres, getMedia, getRandomMovies, getRandomSeries } from '../data/catalog'
import { useFavoritesStore } from '../stores/favorites'

const props = defineProps({
  title: { type: String, required: true },
  isSeries: Boolean,
  favoritesOnly: Boolean,
  featured: Boolean,
  mixed: Boolean,
  showGenreFilter: { type: Boolean, default: true },
})

const favorites = useFavoritesStore()
const search = ref('')
const genre = ref('Tous')
const catalogGenres = ref(new Map())
const genreError = ref('')
const type = ref('all')
const media = ref([])
const loading = ref(true)
const error = ref('')

const isFilmCatalog = computed(() => !props.mixed && !props.isSeries)
const filmQuery = computed(() => isFilmCatalog.value ? search.value.trim() : '')
const isSerieCatalog = computed(() => !props.mixed && props.isSeries)
const serieQuery = computed(() => isSerieCatalog.value ? search.value.trim() : '')

const usesCatalogGenres = computed(() => !props.mixed && !props.favoritesOnly && props.showGenreFilter)
const genreId = computed(() => {
  if (!usesCatalogGenres.value || genre.value === 'Tous') return undefined
  return [...catalogGenres.value].find(([, label]) => label === genre.value)?.[0]
})

const page = ref(1)
const totalPages = ref(1)
const editingMedia = ref(null)
const commentDraft = ref('')
const commentRating = ref('')
const commentInput = ref(null)
watch(editingMedia, async (item) => {
  if (!item) return
  await nextTick()
  commentInput.value?.focus()
})
watch([usesCatalogGenres, () => props.isSeries], async ([enabled, isSeries], previous, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  genre.value = 'Tous'
  catalogGenres.value = new Map()
  genreError.value = ''
  if (!enabled) return

  try {
    const availableGenres = await getGenres(isSeries ? 'series' : 'movie')
    if (active) catalogGenres.value = availableGenres
  } catch (cause) {
    if (active) genreError.value = cause.message
  }
}, { immediate: true })
watch([filmQuery, serieQuery, genreId, () => props.isSeries], () => {
  page.value = 1
})

watch([
  () => props.mixed,
  () => props.isSeries,
  () => props.featured,
  () => props.favoritesOnly,
  () => props.favoritesOnly ? favorites.ids : null,
  filmQuery,
  serieQuery,
  genreId,
  page,
], async ([, , , favoritesOnly, favoriteIds], previous, onCleanup) => {
  let active = true
  const controller = new AbortController()
  onCleanup(() => {
    active = false
    controller.abort()
  })
  error.value = ''
  loading.value = !favoritesOnly
  if (!favoritesOnly || !previous?.[3]) media.value = []
  try {
    if (favoritesOnly) {
      media.value = media.value.filter((item) => favorites.has(item.id, item.type))
      const displayedIds = new Set(media.value.map((item) =>
        item.type === 'series' ? `series:${item.id}` : item.id,
      ))
      const missingIds = favoriteIds.filter((id) => !displayedIds.has(id))
      loading.value = !media.value.length && missingIds.length > 0
      if (!missingIds.length) return

      const items = await Promise.all(missingIds.map((id) =>
        typeof id === 'string' ? getMedia(id.slice('series:'.length), true) : getMedia(id),
      ))
      if (active) media.value = [...media.value, ...items]
    } else if (props.mixed) {
      if (props.featured) {
        const [movies, series] = await Promise.all([getRandomMovies(), getRandomSeries()])
        if (active) media.value = [...movies.slice(0, 6), ...series.slice(0, 6)]
      } else {
        const items = await getCatalog()
        if (active) media.value = items
      }
    } else {
      const query = props.isSeries ? serieQuery.value : filmQuery.value
      const result = await getDisplayCatalogPage(
        props.isSeries, page.value, query, genreId.value, controller.signal,
      )

      if (active) {
        media.value = result.items
        totalPages.value = result.totalPages
      }
    }
  } catch (cause) {
    if (active) error.value = cause.message
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })
function mediaGenres(item) {
  return item.genres.length ? item.genres : ['Genre non renseigné']
}

const genres = computed(() => ['Tous', ...new Set(
  usesCatalogGenres.value ? catalogGenres.value.values() : media.value.flatMap(mediaGenres),
)])
const searchLabel = computed(() => {
  if (props.mixed) return 'Rechercher un titre'
  return props.isSeries ? 'Rechercher une série' : 'Rechercher un film'
})
const resultLabel = computed(() => {
  if (props.mixed) return 'titre'
  return props.isSeries ? 'série' : 'film'
})
const filteredMedia = computed(() => {
  if (!props.mixed && !props.favoritesOnly) return media.value

  const query = search.value.trim().toLocaleLowerCase('fr')
  return media.value.filter((item) =>
    (!props.showGenreFilter || genre.value === 'Tous' || mediaGenres(item).includes(genre.value)) &&
    item.title.toLocaleLowerCase('fr').includes(query) &&
    (!props.mixed || type.value === 'all' || item.type === type.value) &&
    (!props.favoritesOnly || favorites.has(item.id, item.type)),
  )
})

function detailLocation(item) {
  return {
    name: item.type === 'series' ? 'serie-detail' : 'film-detail',
    params: { id: item.id },
  }
}

function toggleComment(item) {
  const favorite = favorites.getFavorite(item.id, item.type)
  if (!favorite) return

  if (editingMedia.value?.id === item.id && editingMedia.value?.type === item.type) {
    editingMedia.value = null
    return
  }

  editingMedia.value = item
  commentDraft.value = favorite.comment ?? ''
  commentRating.value = favorite.rating ?? ''
}

function closeComment() {
  editingMedia.value = null
}

async function saveComment() {
  const item = editingMedia.value
  if (!item) return
  const saved = await favorites.saveComment(
    item.id,
    item.type,
    commentDraft.value,
    Number(commentRating.value),
  )
  if (saved) closeComment()
}

function resetFilters() {
  search.value = ''
  genre.value = 'Tous'
  type.value = 'all'
}
</script>

<template>
  <section class="catalog" aria-labelledby="catalog-title">
    <CatalogFilters
      v-model:search="search"
      v-model:genre="genre"
      v-model:type="type"
      :genres="genres"
      :search-label="searchLabel"
      :show-type-filter="mixed"
      :show-genre-filter="showGenreFilter"
    >
      <template #heading>
        <div>
          <p v-if="featured" class="eyebrow">VOTRE PROCHAINE SÉANCE</p>
          <component :is="featured ? 'h2' : 'h1'" id="catalog-title" class="catalog-title">{{ title }}<span>.</span></component>
        </div>
      </template>
      <template #results>
        {{ filteredMedia.length }} {{ resultLabel }}{{ filteredMedia.length > 1 ? 's' : '' }}
      </template>
    </CatalogFilters>
    <p v-if="genreError && !error" role="status">Impossible de charger les filtres de genre.</p>
    <p v-if="loading || (favoritesOnly && favorites.loading)" role="status">
      {{ favoritesOnly ? 'Chargement des favoris…' : 'Chargement du catalogue…' }}
    </p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <div v-else-if="filteredMedia.length" class="movie-grid">
      <article v-for="(item, index) in filteredMedia" :key="`${item.type}-${item.id}-${favoritesOnly ? '' : index}`" class="movie-card">
        <div class="poster-wrap">
          <RouterLink class="poster-button" :to="detailLocation(item)" :aria-label="`Voir la fiche de ${item.title}`">
            <img v-if="item.poster" :src="`https://image.tmdb.org/t/p/w500/${item.poster}`" :alt="`Affiche de ${item.title}`" loading="lazy">
            <span v-else>Affiche indisponible</span>
            <span class="poster-overlay"><span>Découvrir ↗</span></span>
          </RouterLink>
          <span class="rating"><span aria-hidden="true">★</span> {{ item.score }}</span>
          <div class="poster-actions">
            <button
              class="favorite-button"
              :class="{ saved: favorites.has(item.id, item.type) }"
              :aria-label="favorites.has(item.id, item.type) ? `Retirer ${item.title} de ma liste` : `Ajouter ${item.title} à ma liste`"
              :aria-pressed="favorites.has(item.id, item.type)"
              :disabled="favorites.pending"
              @click="favorites.toggle(item.id, item.type)"
            >{{ favorites.has(item.id, item.type) ? '✓' : '+' }}</button>
            <button
              v-if="favoritesOnly && favorites.getFavorite(item.id, item.type)"
              class="comment-button"
              :aria-label="favorites.getFavorite(item.id, item.type).comment ? `Modifier le commentaire pour ${item.title}` : `Ajouter un commentaire pour ${item.title}`"
              :aria-expanded="editingMedia?.id === item.id && editingMedia?.type === item.type"
              @click="toggleComment(item)"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.1A7.5 7.5 0 1 1 20 11.5Z" />
                <path d="M8.5 11.5h7M8.5 14.5h4" />
              </svg>
            </button>
          </div>
        </div>
        <h3><RouterLink :to="detailLocation(item)">{{ item.title }}</RouterLink></h3>
        <p class="movie-meta">{{ item.year }}<span>•</span>{{ mediaGenres(item).join(', ') }}</p>
        <div v-if="favoritesOnly && favorites.getFavorite(item.id, item.type)" class="favorite-comment">
          <p v-if="favorites.getFavorite(item.id, item.type).comment">
            {{ favorites.getFavorite(item.id, item.type).comment }}
            <span v-if="favorites.getFavorite(item.id, item.type).rating">
              · {{ favorites.getFavorite(item.id, item.type).rating }}/5
            </span>
          </p>
        </div>
      </article>
    </div>
    <div v-else class="empty-state">
      <template v-if="favoritesOnly && !favorites.ids.length">
        <h3>Votre prochaine séance commence ici.</h3>
        <p>Ajoutez des films et des séries à votre liste avec le bouton + sur les affiches.</p>
        <RouterLink class="secondary-button" :to="{ name: 'films' }">Voir tous les films</RouterLink>
      </template>
      <template v-else>
        <h3>{{ mixed ? 'Aucun titre trouvé.' : isSeries ? 'Aucune série trouvée.' : 'Aucun film trouvé.' }}</h3>
        <p>Essayez un autre titre ou un autre genre.</p>
        <button class="secondary-button" @click="resetFilters">Réinitialiser les filtres</button>
      </template>
    </div>
    <nav v-if="!mixed && !error && totalPages > 1" class="pagination" aria-label="Pagination">
      <button class="secondary-button" type="button" :disabled="loading || page <= 1" @click="page--">
        <span aria-hidden="true">←</span>
        Précédent
      </button>

      <span class="pagination-page">Page {{ page }} sur {{ totalPages }}</span>

      <button class="primary-button" type="button" :disabled="loading || page >= totalPages" @click="page++">
        Suivant
        <span aria-hidden="true">→</span>
      </button>
    </nav>
    <div
      v-if="editingMedia"
      class="comment-backdrop"
      role="presentation"
      @click.self="closeComment"
      @keydown.esc="closeComment"
    >
      <section
        class="comment-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="comment-dialog-title"
        tabindex="-1"
      >
        <button class="comment-close" type="button" aria-label="Fermer" @click="closeComment">×</button>
        <p class="eyebrow">VOTRE AVIS</p>
        <h2 id="comment-dialog-title">Commenter {{ editingMedia.title }}</h2>
        <p class="comment-visibility">Votre avis est visible par les membres connectés.</p>
        <form class="comment-form" @submit.prevent="saveComment">
          <label for="comment-rating">Votre note</label>
          <select id="comment-rating" v-model="commentRating" required>
            <option value="" disabled>Choisir une note</option>
            <option v-for="rating in 5" :key="rating" :value="rating">{{ rating }}/5</option>
          </select>
          <label for="comment-message">Votre commentaire</label>
          <textarea
            id="comment-message"
            ref="commentInput"
            v-model="commentDraft"
            required
            rows="4"
            placeholder="Votre commentaire…"
          ></textarea>
          <div class="comment-form-actions">
            <button class="primary-button" type="submit" :disabled="favorites.commentPending || !commentDraft.trim() || !commentRating">
              {{ favorites.commentPending ? 'Enregistrement…' : 'Publier mon avis' }}
            </button>
            <button class="secondary-button" type="button" @click="closeComment">Annuler</button>
          </div>
        </form>
      </section>
    </div>
  </section>
</template>

<style scoped>
.poster-actions {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: flex;
  gap: 8px;
}

.poster-actions .favorite-button,
.comment-button {
  position: static;
  width: 34px;
  height: 34px;
  border: 1px solid #ffffff50;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #181a20e8;
}

.poster-actions .favorite-button {
  font-size: 20px;
}

.poster-actions .favorite-button.saved {
  background: #d8f378;
  color: #171c0b;
  border-color: #d8f378;
}

.comment-button svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.favorite-comment {
  margin-top: 12px;
}

.favorite-comment > p {
  margin: 0;
  padding: 10px 12px;
  border-left: 2px solid #d8f378;
  border-radius: 0 5px 5px 0;
  background: #ffffff0a;
  color: #c4c6cb;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
}

.favorite-comment > p span {
  color: #d8f378;
  white-space: nowrap;
}

.comment-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 20px;
  background: #08090bd9;
}

.comment-dialog {
  position: relative;
  width: min(100%, 480px);
  max-height: min(90vh, 700px);
  overflow: auto;
  padding: 32px;
  border: 1px solid #393c43;
  border-radius: 12px;
  background: #1b1d22;
  box-shadow: 0 20px 70px #0009;
}

.comment-dialog h2 {
  padding-right: 28px;
  font-size: 24px;
  line-height: 1.3;
}

.comment-visibility {
  margin: 10px 0 22px;
  color: #a4a7ae;
  font-size: 12px;
}

.comment-close {
  position: absolute;
  top: 14px;
  right: 14px;
  width: 34px;
  height: 34px;
  border: 1px solid #ffffff26;
  border-radius: 50%;
  background: #ffffff0a;
  font-size: 24px;
}

.comment-form {
  display: grid;
  gap: 9px;
}

.comment-form label {
  margin-top: 6px;
  color: #d5d7dc;
  font-size: 12px;
  font-weight: 600;
}

.comment-form select {
  width: 100%;
  border: 1px solid #393c43;
  border-radius: 6px;
  padding: 10px;
  background: #101114;
  color: #f7f7f8;
}

.comment-form textarea {
  width: 100%;
  resize: vertical;
  border: 1px solid #393c43;
  border-radius: 6px;
  padding: 10px;
  background: #1b1d22;
  color: #f7f7f8;
  font: inherit;
  font-size: 12px;
}

.comment-form-actions {
  display: flex;
  gap: 8px;
}

.comment-form-actions button {
  padding: 8px 12px;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 480px) {
  .comment-dialog {
    padding: 25px 20px;
  }
}

.catalog-title {
  margin: 0;
  font-size: 30px;
  font-weight: 600;
  letter-spacing: -1px;
}

.catalog-title > span {
  color: #d8f378;
}

.poster-button:focus-visible {
  outline-offset: -5px;
}

.pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: clamp(8px, 2vw, 18px);
  margin-top: 32px;
}

.pagination button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
}

.pagination button span {
  margin: 0;
  font-size: 14px;
}

.pagination button:not(:disabled):hover {
  box-shadow: 0 0 0 1px #d8f378;
}

.pagination button:focus-visible {
  outline: 2px solid #d8f378;
  outline-offset: 3px;
}

.pagination button:disabled {
  opacity: 0.45;
  cursor: default;
}

.pagination-page {
  color: #d8f378;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>
