import type { QueryClient } from '@tanstack/vue-query'
import type { RouteLocationRaw, Router } from 'vue-router'

import type { Moi } from '../api/types'
import { nettoyerCheminRetour } from '../fonctionnalites/session/cheminRetour'
import { demarrerSession } from '../fonctionnalites/session/demarrage'
import { clesSession, optionsMoi } from '../fonctionnalites/session/requetes'
import type { useSessionStore } from '../fonctionnalites/session/session'

type Session = ReturnType<typeof useSessionStore>

export interface EtatGarde {
  statut: 'anonyme' | 'joueur'
  /** Code de la salle ou se trouve le joueur, d'apres `moi` ; `null` s'il n'est dans aucune salle. */
  salleCourante: string | null
}

export interface Destination {
  path: string
  public: boolean
  retour?: unknown
}

/**
 * Table de l'ADR 0003 point 7. PURE, sans Vue ni routeur. Rend `null` quand la destination est bonne, sinon ou aller
 * (`router.replace`, jamais `push`). Une decision ne se contredit jamais : appliquee a son propre resultat, elle rend `null`.
 */
export function decideRoute(etat: EtatGarde, destination: Destination): RouteLocationRaw | null {
  if (etat.statut === 'anonyme') {
    if (destination.public) return null
    const retour = nettoyerCheminRetour(destination.path)
    return retour === '/' ? { path: '/pseudo' } : { path: '/pseudo', query: { retour } }
  }
  if (destination.path === '/pseudo') {
    const retour = nettoyerCheminRetour(destination.retour)
    if (retour !== '/') return { path: retour }
    return { path: etat.salleCourante ? `/salle/${etat.salleCourante}` : '/' }
  }
  if (destination.path === '/' && etat.salleCourante)
    return { path: `/salle/${etat.salleCourante}` }
  return null
}

function etatGarde(session: Session, queryClient: QueryClient): EtatGarde {
  const moi = queryClient.getQueryData<Moi>(clesSession.moi)
  return {
    statut: session.statut === 'joueur' ? 'joueur' : 'anonyme',
    salleCourante: moi?.salleCourante?.code ?? null,
  }
}

/** Branche la garde : attend `moi` a la premiere navigation seulement, puis applique `decideRoute`. */
export function installerGarde(router: Router, session: Session, queryClient: QueryClient): void {
  router.beforeEach(async (to) => {
    if (session.statut === 'inconnu') await demarrerSession(session, queryClient)
    // Erreur au demarrage : l'ecran de demarrage couvre la page et propose « Reessayer », qui rejoue la garde.
    if (session.erreurDemarrage !== null) return true
    return (
      decideRoute(etatGarde(session, queryClient), {
        path: to.path,
        public: to.meta.public === true,
        retour: to.query.retour,
      }) ?? true
    )
  })
}

/**
 * Rejoue la garde sur la page affichee, apres un changement venu d'ailleurs (un 401, un autre onglet) :
 * l'utilisateur est conduit la ou il doit etre sans qu'une navigation soit demandee.
 */
export async function rejouerGarde(
  router: Router,
  session: Session,
  queryClient: QueryClient,
): Promise<void> {
  const actuelle = router.currentRoute.value
  if (session.statut === 'joueur' && queryClient.getQueryData(clesSession.moi) === undefined) {
    await queryClient.fetchQuery(optionsMoi()).catch(() => undefined)
  }
  const decision = decideRoute(etatGarde(session, queryClient), {
    path: actuelle.path,
    public: actuelle.meta.public === true,
    retour: actuelle.query.retour,
  })
  if (decision !== null) await router.replace(decision)
}
