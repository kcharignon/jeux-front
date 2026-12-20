import type { QueryClient } from '@tanstack/vue-query'
import { watch } from 'vue'
import type { Router } from 'vue-router'

import { creerMiddlewareAuth } from '../../api/auth'
import type { ClientApi } from '../../api/client'
import { installerGarde, rejouerGarde } from '../../router/garde'
import { clesSession } from './requetes'
import { useSessionStore } from './session'
import { CLE_JOUEUR, CLE_PSEUDO, lireIdJoueur } from './stockage'

export interface DependancesSession {
  client: ClientApi
  queryClient: QueryClient
  router: Router
}

/**
 * Branche toute la session a l'application (appele une fois, au demarrage) :
 * middleware `Authorization`, garde de routes, fin de session sur 401, suivi des autres onglets (evenement `storage`).
 * Rend une fonction qui retire les ecouteurs (tests).
 */
export function installerSession({ client, queryClient, router }: DependancesSession): () => void {
  const session = useSessionStore()

  client.use(
    creerMiddlewareAuth({
      lireId: lireIdJoueur,
      surNonAuthentifie: (idUtilise) => {
        session.oublierJoueur(idUtilise)
      },
    }),
  )

  installerGarde(router, session, queryClient)

  // Un joueur qui devient anonyme (401) ou qui change (autre onglet) : on vide les caches puis on le replace.
  const arreterSurveillance = watch(
    () => session.statut,
    (nouveau, ancien) => {
      if (ancien === 'inconnu' || nouveau === ancien) return
      if (ancien === 'joueur') queryClient.clear()
      void rejouerGarde(router, session, queryClient)
    },
  )

  function surStorage(evenement: StorageEvent) {
    // Le pseudo a change dans un autre onglet : on relit le joueur (ses ecrans montrent le nouveau pseudo).
    if (evenement.key === CLE_PSEUDO) {
      if (session.statut === 'joueur')
        void queryClient.invalidateQueries({ queryKey: clesSession.moi })
      return
    }
    // `key === null` : le stockage a ete vide d'un coup. Sinon, seul l'uuid nous interesse.
    if (evenement.key !== null && evenement.key !== CLE_JOUEUR) return
    const avant = session.statut
    const idAvant = evenement.oldValue
    session.synchroniser()
    // L'uuid a change ailleurs sans changer de statut (un autre joueur) : tout ce qu'on sait du precedent est faux.
    // On remet les requetes a zero ET on relit celles qui sont affichees (les ecrans montrent le nouveau joueur).
    if (avant === 'joueur' && session.statut === 'joueur' && idAvant !== evenement.newValue) {
      void queryClient.resetQueries().then(() => rejouerGarde(router, session, queryClient))
    }
  }
  window.addEventListener('storage', surStorage)

  return () => {
    arreterSurveillance()
    window.removeEventListener('storage', surStorage)
  }
}
