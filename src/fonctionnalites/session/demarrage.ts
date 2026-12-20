import type { QueryClient } from '@tanstack/vue-query'

import { clesSession, optionsMoi } from './requetes'
import type { useSessionStore } from './session'
import { lireIdJoueur } from './stockage'

type Session = ReturnType<typeof useSessionStore>

/**
 * Premiere navigation de la visite : sans uuid, aucun appel (anonyme) ; avec un uuid, un seul `GET /moi` qui rend le pseudo
 * et la salle courante. Un 401 est deja traite par le middleware (uuid efface, anonyme). Toute autre erreur (reseau, 429, 5xx)
 * GARDE l'uuid : le joueur reste `joueur` et l'ecran propose « Reessayer ».
 */
export async function demarrerSession(session: Session, queryClient: QueryClient): Promise<void> {
  session.erreurDemarrage = null
  if (lireIdJoueur() === null) {
    session.synchroniser()
    return
  }
  try {
    await queryClient.fetchQuery(optionsMoi())
    session.synchroniser()
  } catch (erreur) {
    session.synchroniser()
    if (session.statut === 'joueur') session.erreurDemarrage = erreur
    else queryClient.removeQueries({ queryKey: clesSession.moi })
  }
}
