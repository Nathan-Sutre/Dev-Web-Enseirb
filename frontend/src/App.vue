<script setup>
import { onMounted } from 'vue'
import { RouterView } from 'vue-router'
import NavBar from './components/NavBar.vue'
import SiteFooter from './components/SiteFooter.vue'
import { useFavoritesStore } from './stores/favorites'

const favorites = useFavoritesStore()
onMounted(() => favorites.loadFavorites())
</script>

<template>
  <div class="site-shell">
    <NavBar />

    <main>
      <p v-if="favorites.error" role="alert">{{ favorites.error }}</p>
      <RouterView v-slot="{ Component, route }">
        <component :is="Component" :key="route.name" />
      </RouterView>
    </main>

    <SiteFooter />
  </div>
</template>
