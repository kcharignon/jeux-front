import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { unwrap } from '../../api/client'
import { clientApi } from '../../api/instance'
import type { Jeu, Salle } from '../../api/types'
import { enregistrerSalle } from '../salle/requetes'

/** Cles du cache. */
export const clesJeu = { catalogue: ['jeux'] as const }

/**
 * Le catalogue des jeux (`GET /api/v1/jeux`) : il ne change qu'a une nouvelle version du back, une lecture tous les quarts
 * d'heure suffit. Les ecrans lisent les bornes de joueurs ICI, jamais en dur.
 */
export function useJeuxRequete(actif: MaybeRefOrGetter<boolean> = true) {
  return useQuery({
    queryKey: clesJeu.catalogue,
    queryFn: async (): Promise<Jeu[]> => (await unwrap(clientApi().GET('/api/v1/jeux'))).member,
    enabled: computed(() => toValue(actif)),
    staleTime: 15 * 60_000,
  })
}

export interface DemandeLancement {
  code: string
  /** Identifiant du jeu (`Jeu.id`). */
  jeu: string
}

/**
 * `POST /salles/{code}/parties` (reserve a l'hote) : rend la salle, dont `partie` est renseignee. On l'ecrit dans les caches
 * SANS rappel ; le temps reel dit la meme chose aux autres (`partie.lancee`). Tout ou rien : si le back refuse, rien ne change.
 */
export function useLancerPartieMutation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ code, jeu }: DemandeLancement): Promise<Salle> =>
      unwrap(
        clientApi().POST('/api/v1/salles/{code}/parties', {
          params: { path: { code } },
          body: { jeu },
        }),
      ),
    onSuccess: (salle) => enregistrerSalle(client, salle),
  })
}
