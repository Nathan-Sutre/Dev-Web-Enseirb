<script setup>
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
</script>

<template>
  <section class="catalog" aria-labelledby="profile-title">
    <h1 id="profile-title">Profil</h1>
    <p>Nom : {{ auth.user?.name }}</p>
  </section>
</template>
