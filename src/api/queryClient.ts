import { QueryClient } from '@tanstack/vue-query'

import { ErreurApi } from './erreurs'

/**
 * Regles de nouvelle tentative (ticket JF-004) : jamais sur un refus du back (c'est une reponse, la rejouer ne change rien),
 * deux fois seulement sur une coupure reseau. Le reste, c'est le bouton « Reessayer » du joueur.
 */
export function creerQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (nombre, erreur) =>
          erreur instanceof ErreurApi && erreur.code === 'RESEAU' && nombre < 2,
        retryDelay: (nombre) => 500 * 2 ** nombre,
      },
      mutations: { retry: false },
    },
  })
}
