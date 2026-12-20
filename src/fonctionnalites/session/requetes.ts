import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed } from 'vue'

import { unwrap } from '../../api/client'
import { ErreurApi } from '../../api/erreurs'
import { clientApi } from '../../api/instance'
import type { Moi } from '../../api/types'
import { useSessionStore } from './session'
import { adopterIdJoueur, ecrireDernierPseudo, estUuid } from './stockage'

/** Cles du cache. AUCUNE ne contient l'uuid et rien de ce qu'elles gardent ne le contient. */
export const clesSession = { moi: ['moi'] as const }

export function optionsMoi() {
  return queryOptions({
    queryKey: clesSession.moi,
    queryFn: (): Promise<Moi> => unwrap(clientApi().GET('/api/v1/moi')),
    staleTime: 30_000,
  })
}

/** Le joueur (pseudo et salle courante) : un seul appel, rendu par le back d'apres l'uuid. */
export function useMoiRequete() {
  const session = useSessionStore()
  return useQuery({ ...optionsMoi(), enabled: computed(() => session.statut === 'joueur') })
}

export interface JoueurCreeLocal {
  pseudo: string
  /** Faux quand un autre onglet a gagne la course : on a adopte SON uuid et abandonne le notre. */
  adopte: boolean
}

/**
 * Cree le joueur. Le `mutationFn` ecrit l'uuid dans le stockage et NE REND QUE le pseudo : l'uuid ne passe ni par les donnees
 * de la mutation ni par un cache (ADR 0003 point 2). Le `201` ne renvoie pas `expireLe` utile : on l'ignore.
 */
export function useCreerJoueurMutation() {
  const client = useQueryClient()
  const session = useSessionStore()
  return useMutation({
    mutationFn: async (pseudo: string): Promise<JoueurCreeLocal> => {
      const cree = await unwrap(clientApi().POST('/api/v1/joueurs', { body: { pseudo } }))
      if (!estUuid(cree.id)) throw new ErreurApi('INCONNU', 201)
      const gagnant = await adopterIdJoueur(cree.id)
      ecrireDernierPseudo(cree.pseudo)
      return { pseudo: cree.pseudo, adopte: gagnant === cree.id }
    },
    onSuccess: ({ pseudo, adopte }) => {
      session.synchroniser()
      if (adopte) {
        // Un joueur tout neuf n'est dans aucune salle : pas d'appel de plus.
        client.setQueryData<Moi>(clesSession.moi, { pseudo, salleCourante: null })
      } else {
        // Un autre onglet a cree son joueur avant nous : on relit qui est le joueur retenu.
        void client.invalidateQueries({ queryKey: clesSession.moi })
      }
    },
  })
}
