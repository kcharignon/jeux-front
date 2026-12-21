import { createRouter, createWebHistory, type Router, type RouterHistory } from 'vue-router'

import AccueilView from '../vues/AccueilView.vue'
import SalleView from '../vues/SalleView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    /** Route ouverte a tout le monde, sans pseudo (la garde, ADR 0003 point 7, protege toutes les autres). */
    public?: boolean
  }
}

export function creerRouter(history: RouterHistory = createWebHistory()): Router {
  return createRouter({
    history,
    routes: [
      { path: '/', name: 'accueil', component: AccueilView },
      // La salle ET son ecran de jeu (`/salle/<code>/jeu`) sont UNE route : meme page, meme connexion en direct, aucune
      // nouvelle arrivee quand on passe de l'un a l'autre. C'est `SalleView` qui choisit ce qu'elle montre.
      {
        path: '/salle/:code/:ecran(jeu)?',
        name: 'salle',
        component: SalleView,
      },
      {
        path: '/pseudo',
        name: 'pseudo',
        component: () => import('../vues/PseudoView.vue'),
        meta: { public: true },
      },
      // Catalogue de design : public (ADR 0001).
      {
        path: '/design',
        name: 'design',
        component: () => import('../vues/DesignView.vue'),
        meta: { public: true },
      },
      // L'atelier de dessin (la zone de dessin seule, sans salle) : public, comme le catalogue.
      {
        path: '/design/dessin',
        name: 'atelier-dessin',
        component: () => import('../vues/AtelierDessinView.vue'),
        meta: { public: true },
      },
      {
        path: '/:chemin(.*)*',
        name: 'introuvable',
        component: () => import('../vues/NonTrouveView.vue'),
        meta: { public: true },
      },
    ],
  })
}
