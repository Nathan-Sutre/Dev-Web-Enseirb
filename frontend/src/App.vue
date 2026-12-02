<script setup>
import { RouterLink, RouterView } from 'vue-router'
import NavBar from './components/NavBar.vue'
import SiteFooter from './components/SiteFooter.vue'
import { useFavoritesStore } from './stores/favorites'

const favorites = useFavoritesStore()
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

    <aside v-if="favorites.showLoginNotice" class="login-notice" aria-label="Connexion requise">
      <p role="alert">Connectez-vous pour ajouter des favoris.</p>
      <RouterLink class="primary-button" :to="{ name: 'connexion' }" @click="favorites.showLoginNotice = false">
        Se connecter
      </RouterLink>
      <button
        class="close-notice"
        type="button"
        aria-label="Fermer le message"
        @click="favorites.showLoginNotice = false"
      >×</button>
    </aside>
  </div>
</template>

<style scoped>
.login-notice {
  position: fixed;
  z-index: 20;
  right: 16px;
  bottom: 16px;
  width: min(360px, calc(100% - 32px));
  padding: 18px 48px 18px 18px;
  border: 1px solid #292c32;
  border-left: 3px solid #d8f378;
  border-radius: 14px;
  background: #17191e;
  box-shadow: 0 8px 24px #0006;
}

.login-notice p {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.5;
}

.login-notice .primary-button {
  display: inline-block;
}

.close-notice {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 32px;
  height: 32px;
  border-radius: 7px;
  background: #ffffff14;
  font-size: 20px;
}
</style>
