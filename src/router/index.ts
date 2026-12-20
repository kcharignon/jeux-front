import { createRouter, createWebHistory, type Router, type RouterHistory } from 'vue-router'

import AccueilView from '../vues/AccueilView.vue'

export function creerRouter(history: RouterHistory = createWebHistory()): Router {
  return createRouter({
    history,
    routes: [{ path: '/', name: 'accueil', component: AccueilView }],
  })
}
