import { createRouter, createWebHistory, type Router, type RouterHistory } from 'vue-router'

import AccueilView from '../vues/AccueilView.vue'

export function creerRouter(history: RouterHistory = createWebHistory()): Router {
  return createRouter({
    history,
    routes: [
      { path: '/', name: 'accueil', component: AccueilView },
      // Catalogue de design : public (ADR 0001).
      { path: '/design', name: 'design', component: () => import('../vues/DesignView.vue') },
    ],
  })
}
