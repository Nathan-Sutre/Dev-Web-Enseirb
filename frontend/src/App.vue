<script setup>
import { ref, shallowRef, watch } from 'vue'
import { RouterLink, RouterView, useRouter } from 'vue-router'
import NavBar from './components/NavBar.vue'
import SiteFooter from './components/SiteFooter.vue'
import { useFavoritesStore } from './stores/favorites'

const favorites = useFavoritesStore()
const router = useRouter()
const backgroundRoute = shallowRef(null)
const detailDialog = ref(null)

watch(router.currentRoute, (to, from) => {
  if (backgroundRoute.value) {
    detailDialog.value?.close()
    favorites.showLoginNotice = false
  }
  backgroundRoute.value = to.meta.mediaDetail && from.meta.catalog ? from : null
}, { flush: 'sync' })

watch(detailDialog, (dialog) => {
  dialog?.showModal()
}, { flush: 'post' })

function closeDetail() {
  router.back()
}
</script>

<template>
  <div class="site-shell">
    <NavBar />

    <main>
      <p v-if="favorites.error" role="alert">{{ favorites.error }}</p>
      <RouterView :route="backgroundRoute ?? undefined" v-slot="{ Component, route }">
        <component :is="Component" :key="route.name" />
      </RouterView>
      <dialog
        v-if="backgroundRoute"
        ref="detailDialog"
        class="detail-dialog"
        aria-label="Fiche du film ou de la série"
        @cancel.prevent="closeDetail"
        @click.self="closeDetail"
      >
        <button class="close-detail" type="button" aria-label="Fermer la fiche" autofocus @click="closeDetail">×</button>
        <RouterView v-slot="{ Component }">
          <component :is="Component" in-dialog />
        </RouterView>
      </dialog>
    </main>

    <SiteFooter />

    <Teleport :to="detailDialog" :disabled="!detailDialog">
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
    </Teleport>
  </div>
</template>

<style scoped>
.detail-dialog {
  position: fixed;
  inset: 0;
  width: min(900px, calc(100% - 32px));
  max-height: calc(100dvh - 32px);
  margin: auto;
  padding: 48px 0 0;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid #393c43;
  border-radius: 14px;
  background: #1b1d22;
  color: inherit;
}

.detail-dialog::backdrop {
  background: rgb(0 0 0 / 55%);
}

:global(html:has(.detail-dialog[open])) {
  overflow: hidden;
}

.close-detail {
  position: absolute;
  top: 8px;
  right: 12px;
  width: 36px;
  height: 36px;
  border-radius: 7px;
  background: #ffffff14;
  font-size: 24px;
}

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
