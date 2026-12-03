<template>
  <section class="not-found" aria-labelledby="not-found-title">
    <p class="not-found-code">404</p>
    <h1 id="not-found-title">Page introuvable</h1>
    <p>La page que vous cherchez n’existe pas ou a été déplacée.</p>
    <RouterLink :to="{ name: 'home' }" class="not-found-link">Retour à l’accueil</RouterLink>
  </section>
</template>

<script setup>
import { RouterLink } from 'vue-router'
</script>

<style scoped>
.not-found {
  min-height: 60vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  text-align: center;
  padding: 2rem;
}

.not-found-code {
  font-size: 4rem;
  font-weight: 700;
  margin: 0;
}

.not-found-link {
  margin-top: 1rem;
}
</style>
