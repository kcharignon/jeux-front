import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import type { QueryClient } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { unwrap } from '../../api/client'
import { ErreurApi } from '../../api/erreurs'
import { clientApi } from '../../api/instance'
import type { Moi, Salle } from '../../api/types'
import { clesSession } from '../session/requetes'
import { ecrireDernierPseudo } from '../session/stockage'

/** Cles du cache. Le code est TOUJOURS en majuscules. */
export const clesSalle = { detail: (code: string) => ['salle', code] as const }

/** Intervalle de la lecture reguliere (en attendant le temps reel de JF-006). */
export const INTERVALLE_LECTURE_MS = 3000

/**
 * Apres une salle recue du back (creer, rejoindre, ou rendue par `moi`) : on ecrit les deux caches, SANS rappel.
 * Si `moi` n'est pas en cache (cas rare), on le relit.
 */
export function enregistrerSalle(client: QueryClient, salle: Salle): void {
  const moi = client.getQueryData<Moi>(clesSession.moi)
  // Rejoindre une autre salle fait quitter la precedente (c'est le back qui le fait) : on n'en garde rien.
  const ancienne = moi?.salleCourante?.code
  if (ancienne !== undefined && ancienne !== salle.code)
    client.removeQueries({ queryKey: clesSalle.detail(ancienne) })
  client.setQueryData(clesSalle.detail(salle.code), salle)
  if (moi) client.setQueryData<Moi>(clesSession.moi, { ...moi, salleCourante: salle })
  else void client.invalidateQueries({ queryKey: clesSession.moi })
}

/** Apres avoir quitte : plus de salle courante AVANT de naviguer (sinon la garde renverrait dans la salle). */
export function oublierSalle(client: QueryClient, code: string): void {
  client.setQueryData<Moi>(clesSession.moi, (moi) => (moi ? { ...moi, salleCourante: null } : moi))
  client.removeQueries({ queryKey: clesSalle.detail(code) })
}

/** Une erreur apres laquelle relire ne servirait a rien (le back a repondu) : jamais de relecture. */
function reponseDefinitive(erreur: unknown): boolean {
  if (!(erreur instanceof ErreurApi)) return false
  return erreur.code !== 'RESEAU' && erreur.code !== 'TROP_DE_REQUETES'
}

/**
 * Lecture reguliere de la salle : toutes les 3 s, jamais en arriere-plan (TanStack met l'intervalle en pause quand l'onglet
 * est cache), relecture immediate au retour de l'onglet. Elle s'ARRETE sur toute reponse du back qui est une erreur
 * (404, 403...) : jamais de relecture d'une salle qui a repondu « introuvable » (le plafond des codes inconnus est par adresse).
 * Sur 429 elle suit `Retry-After` ; sur coupure du reseau elle continue.
 */
export function useSalleRequete(
  code: MaybeRefOrGetter<string>,
  actif: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(() => clesSalle.detail(toValue(code))),
    queryFn: (): Promise<Salle> =>
      unwrap(
        clientApi().GET('/api/v1/salles/{code}', { params: { path: { code: toValue(code) } } }),
      ),
    enabled: computed(() => toValue(actif)),
    // Fraiche juste apres l'arrivee (la salle vient d'etre ecrite) : le premier rappel est celui de l'intervalle.
    staleTime: 2000,
    refetchInterval: (requete) => {
      const erreur = requete.state.error
      if (erreur === null) return INTERVALLE_LECTURE_MS
      if (reponseDefinitive(erreur)) return false
      if (erreur instanceof ErreurApi && erreur.code === 'TROP_DE_REQUETES')
        return Math.max(INTERVALLE_LECTURE_MS, (erreur.reessayerDans ?? 0) * 1000)
      return INTERVALLE_LECTURE_MS
    },
    refetchOnWindowFocus: (requete) => !reponseDefinitive(requete.state.error),
    refetchOnReconnect: (requete) => !reponseDefinitive(requete.state.error),
  })
}

/** `POST /salles` : un seul appel. Ecrit les caches ; le joueur est deplace par l'appelant (`router.replace`). */
export function useCreerSalleMutation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (): Promise<Salle> => unwrap(clientApi().POST('/api/v1/salles')),
    onSuccess: (salle) => enregistrerSalle(client, salle),
  })
}

export interface DemandeRejoindre {
  code: string
  /** Pseudo propre a la salle : envoye SEULEMENT pour corriger un `PSEUDO_DEJA_PRIS` (jamais de nouvel uuid). */
  pseudo?: string
}

/** `POST /salles/{code}/rejoindre`, idempotent. Le corps n'existe que pour une correction de pseudo. */
export function useRejoindreSalleMutation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ code, pseudo }: DemandeRejoindre): Promise<Salle> =>
      unwrap(
        clientApi().POST('/api/v1/salles/{code}/rejoindre', {
          params: { path: { code } },
          ...(pseudo === undefined ? {} : { body: { pseudo } }),
        }),
      ),
    onSuccess: (salle, { pseudo }) => {
      enregistrerSalle(client, salle)
      // Un pseudo corrige et accepte devient celui qu'on pre-remplira la prochaine fois.
      const mien = salle.joueurs.find((joueur) => joueur.estMoi)
      if (pseudo !== undefined && mien) ecrireDernierPseudo(mien.pseudo)
    },
  })
}

/** `POST /salles/{code}/quitter` : 204 toujours. Les caches sont mis a jour par l'appelant, au bon moment. */
export function useQuitterSalleMutation() {
  return useMutation({
    mutationFn: (code: string): Promise<void> =>
      unwrap(
        clientApi().POST('/api/v1/salles/{code}/quitter', { params: { path: { code } } }),
      ).then(() => undefined),
  })
}
