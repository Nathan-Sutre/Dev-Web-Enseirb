import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import MediaCatalog from '../components/MediaCatalog.vue'
import MediaDetailView from '../views/MediaDetailView.vue'
import ProfileView from '../views/ProfileView.vue'
import ReviewsView from '../views/ReviewsView.vue'
import NotFoundView from '../views/NotFoundView.vue'
import { useAuthStore } from '../stores/auth'

export function createAppRouter(pinia, history = createWebHistory(import.meta.env.BASE_URL)) {
  const router = createRouter({
    history,
    scrollBehavior(to, from, savedPosition) {
      if (to.meta.mediaDetail && from.meta.catalog) return false
      return savedPosition ?? { top: 0 }
    },
    routes: [
      { path: '/', redirect: { name: 'home' } },
      { path: '/home', name: 'home', component: HomeView, meta: { catalog: true } },
      {
        path: '/films',
        children: [
          { path: '', name: 'films', component: MediaCatalog, props: { title: 'Films' }, meta: { catalog: true } },
          { path: ':id', name: 'film-detail', component: MediaDetailView, props: true, meta: { mediaDetail: true } },
        ],
      },
      {
        path: '/series',
        children: [
          { path: '', name: 'series', component: MediaCatalog, props: { title: 'Séries', isSeries: true }, meta: { catalog: true } },
          { path: ':id', name: 'serie-detail', component: MediaDetailView, props: (route) => ({ id: route.params.id, isSeries: true }), meta: { mediaDetail: true } },
        ],
      },
      {
        path: '/favorite',
        name: 'favorite',
        component: MediaCatalog,
        props: { title: 'Ma liste', favoritesOnly: true, mixed: true },
        meta: { catalog: true },
      },
      { path: '/profile', name: 'profile', component: ProfileView, meta: { requiresAuth: true } },
      { path: '/comments', name: 'reviews', component: ReviewsView, meta: { requiresAuth: true } },
      {
        path: '/connexion',
        name: 'connexion',
        component: () => import('../views/AuthView.vue'),
      },
      {
        path: '/inscription',
        name: 'inscription',
        component: () => import('../views/AuthView.vue'),
      },
      { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView },
    ],
  })

  router.beforeEach((to) => {
    const auth = useAuthStore(pinia)

    if (to.meta.requiresAuth && !auth.isLoggedIn) {
      return { name: 'connexion', query: { next: to.name } }
    }

    if (to.name === 'connexion' && auth.isLoggedIn) {
      return { name: 'profile' }
    }
  })

  return router
}
