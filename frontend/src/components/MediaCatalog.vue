<script setup>
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import CatalogFilters from './CatalogFilters.vue'
import { getCatalog, getDisplayCatalogPage, getMedia, getRandomMovies, getRandomSeries } from '../data/catalog'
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
const type = ref('all')
const media = ref([])
const loading = ref(true)
const error = ref('')

const isFilmCatalog = computed(() => !props.mixed && !props.isSeries)
const filmQuery = computed(() => isFilmCatalog.value ? search.value.trim() : '')
const isSerieCatalog = computed(() => !props.mixed && props.isSeries)
const serieQuery = computed(() => isSerieCatalog.value ? search.value.trim() : '')

const page = ref(1)
const totalPages = ref(1)
watch([filmQuery, serieQuery, () => props.isSeries], () => {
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
  page,
], async ([, , , favoritesOnly, favoriteIds], previous, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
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
      const result = await getDisplayCatalogPage(props.isSeries, page.value, query)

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

const genres = computed(() => ['Tous', ...new Set(media.value.flatMap(mediaGenres))])
const searchLabel = computed(() => {
  if (props.mixed) return 'Rechercher un titre'
  return props.isSeries ? 'Rechercher une série' : 'Rechercher un film'
})
const resultLabel = computed(() => {
  if (props.mixed) return 'titre'
  return props.isSeries ? 'série' : 'film'
})
const filteredMedia = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('fr')
  return media.value.filter((item) =>
    (!props.showGenreFilter || genre.value === 'Tous' || mediaGenres(item).includes(genre.value)) && 
    (isFilmCatalog.value || isSerieCatalog.value || item.title.toLocaleLowerCase('fr').includes(query)) &&
    (!props.mixed || type.value === 'all' || item.type === type.value) &&
    (genre.value === 'Tous' || mediaGenres(item).includes(genre.value)) &&
    (!props.favoritesOnly || favorites.has(item.id, item.type)),
  )
})

function detailLocation(item) {
  return {
    name: item.type === 'series' ? 'serie-detail' : 'film-detail',
    params: { id: item.id },
  }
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
          <button
            class="favorite-button"
            :class="{ saved: favorites.has(item.id, item.type) }"
            :aria-label="favorites.has(item.id, item.type) ? `Retirer ${item.title} de ma liste` : `Ajouter ${item.title} à ma liste`"
            :aria-pressed="favorites.has(item.id, item.type)"
            :disabled="favorites.pending"
            @click="favorites.toggle(item.id, item.type)"
          >{{ favorites.has(item.id, item.type) ? '✓' : '+' }}</button>
        </div>
        <h3><RouterLink :to="detailLocation(item)">{{ item.title }}</RouterLink></h3>
        <p class="movie-meta">{{ item.year }}<span>•</span>{{ mediaGenres(item).join(', ') }}</p>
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
  </section>
</template>

<style scoped>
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
