<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')

const passwordMessage = ref('')
const passwordError = ref('')
const passwordPending = ref(false)

const deletePassword = ref('')
const deleteMessage = ref('')
const deleteError = ref('')
const deletePending = ref(false)

async function updatePassword() {
  passwordMessage.value = ''
  passwordError.value = ''
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = 'Les nouveaux mots de passe ne correspondent pas.'
    return
  }
  passwordPending.value = true
  try {
    const data = await auth.changePassword(
      currentPassword.value,
      newPassword.value
    )
    passwordMessage.value = data.message || 'Mot de passe modifié avec succès.'
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
  } catch (error) {
    passwordError.value = error.message || 'Une erreur est survenue.'
  } finally {
    passwordPending.value = false
  }
}

async function removeAccount() {
  deleteMessage.value = ''
  deleteError.value = ''
  const confirmation = window.confirm(
    'Es-tu sûr de vouloir supprimer définitivement ton compte ? Cette action est irréversible.'
  )
  if (!confirmation) return
  deletePending.value = true
  try {
    const data = await auth.deleteAccount(deletePassword.value)
    deleteMessage.value = data.message || 'Compte supprimé avec succès.'
    // Nettoyage de la session locale
    auth.accessToken = null
    auth.user = null

    sessionStorage.removeItem('seenflix:access-token')
    sessionStorage.removeItem('seenflix:refresh-token')
    sessionStorage.removeItem('seenflix:user')
    await router.push('/')
  } catch (error) {
    deleteError.value = error.message || 'Impossible de supprimer le compte.'
  } finally {
    deletePending.value = false
  }
}
</script>

<template>
  <section class="profile-page" aria-labelledby="profile-title">
    <div class="profile-intro">
      <p class="eyebrow">SEENFLIX / MON ESPACE</p>
      <h1 id="profile-title">Mon <span>profil</span></h1>
      <p>Gérez vos informations personnelles et la sécurité de votre compte.</p>
    </div>

    <div class="profile-content">
      <article class="profile-card">
        <h2>Mes informations</h2>
        <p class="profile-description">
          Les informations associées à votre compte.
        </p>

        <div class="info-item">
          <span>Adresse e-mail</span>
          <strong>{{ auth.user?.email }}</strong>
        </div>
      </article>

      <article class="profile-card">
        <h2>Modifier mon mot de passe</h2>
        <p class="profile-description">
          Choisissez un nouveau mot de passe pour sécuriser votre compte.
        </p>

        <form @submit.prevent="updatePassword">
          <label for="current-password">Mot de passe actuel</label>
          <input
            id="current-password"
            v-model="currentPassword"
            type="password"
            autocomplete="current-password"
            required
          />

          <label for="new-password">Nouveau mot de passe</label>
          <input
            id="new-password"
            v-model="newPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            required
          />

          <label for="confirm-password">Confirmer le nouveau mot de passe</label>
          <input
            id="confirm-password"
            v-model="confirmPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            required
          />

          <p v-if="passwordMessage" class="success-message">
            {{ passwordMessage }}
          </p>

          <p v-if="passwordError" class="error-message">
            {{ passwordError }}
          </p>

          <button
            type="submit"
            class="primary-button"
            :disabled="passwordPending"
          >
            {{ passwordPending ? 'Modification...' : 'Modifier mon mot de passe' }}
          </button>
        </form>
      </article>

      <article class="profile-card danger-card">
        <h2>Supprimer mon compte</h2>
        <p class="profile-description">
          Les données associées à votre compte seront supprimées.
        </p>

        <form @submit.prevent="removeAccount">
          <label for="delete-password">
            Confirmez votre mot de passe
          </label>

          <input
            id="delete-password"
            v-model="deletePassword"
            type="password"
            autocomplete="current-password"
            required
          />

          <p v-if="deleteError" class="error-message">
            {{ deleteError }}
          </p>

          <button
            type="submit"
            class="danger-button"
            :disabled="deletePending"
          >
            {{ deletePending ? 'Suppression...' : 'Supprimer définitivement mon compte' }}
          </button>
        </form>
      </article>
    </div>
  </section>
</template>

<style scoped>
.profile-page {
  max-width: 1000px;
  margin: 40px auto;
  padding: 0 5% 50px;
}

.profile-intro {
  margin-bottom: 35px;
}

.eyebrow {
  color: #d8f378;
  font-size: 11px;
  letter-spacing: 2px;
}

.profile-intro h1 {
  font-size: clamp(32px, 3.5vw, 46px);
}

.profile-intro h1 span {
  color: #d8f378;
}

.profile-intro > p:last-child,
.profile-description {
  color: #a3a6ae;
  font-size: 13px;
  line-height: 1.7;
}

.profile-content {
  display: grid;
  gap: 22px;
}

.profile-card {
  padding: 28px;
  border: 1px solid #292c32;
  border-radius: 12px;
  background: #141519;
}

.profile-card h2 {
  margin: 0;
  font-size: 21px;
}

.profile-description {
  margin: 10px 0 25px;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 7px;
  background: #1b1d22;
}

.info-item span {
  color: #a3a6ae;
  font-size: 12px;
}

.info-item strong {
  font-size: 14px;
}

form {
  display: flex;
  flex-direction: column;
}

form label {
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 600;
}

form input {
  width: 100%;
  min-width: 0;
  margin-bottom: 22px;
  padding: 14px;
  border: 1px solid #303238;
  border-radius: 7px;
  background: #1b1d22;
  color: #fff;
  font-size: 13px;
}

.primary-button,
.danger-button {
  padding: 14px 20px;
  border: none;
  border-radius: 7px;
  font-weight: 600;
  cursor: pointer;
}

.primary-button {
  background: #d8f378;
  color: #101114;
}

.danger-card {
  border-color: #593438;
}

.danger-button {
  background: #8d343b;
  color: white;
}

@media (max-width: 600px) {
  .profile-page {
    margin-top: 25px;
  }

  .profile-card {
    padding: 22px 18px;
  }
  .success-message {
    color: #d8f378;
    font-size: 13px;
    margin-bottom: 15px;
  }

  .error-message {
    color: #ff7777;
    font-size: 13px;
    margin-bottom: 15px;
  }

  .primary-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}
</style>