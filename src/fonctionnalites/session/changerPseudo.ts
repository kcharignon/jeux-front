import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { unwrap } from '../../api/client'
import { clientApi } from '../../api/instance'
import type { Moi } from '../../api/types'
import { clesSalle } from '../salle/requetes'
import { clesSession } from './requetes'
import { ecrireDernierPseudo } from './stockage'

/**
 * `PUT /moi/pseudo` : le joueur change son pseudo, meme dans une salle (tout ou rien cote back). La reponse est `Moi`
 * a jour (pseudo et salle courante) : on remplace les caches avec, SANS second appel. Un 409 `PSEUDO_DEJA_PRIS` (un autre
 * membre de la salle l'a deja) ne change rien : l'erreur reste sur la mutation, le champ reste ouvert.
 */
export function useChangerPseudoMutation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (pseudo: string): Promise<Moi> =>
      unwrap(clientApi().PUT('/api/v1/moi/pseudo', { body: { pseudo } })),
    onSuccess: (moi) => {
      // Le pseudo accepte devient celui qu'on pre-remplira la prochaine fois (et suit les autres onglets).
      ecrireDernierPseudo(moi.pseudo)
      client.setQueryData(clesSession.moi, moi)
      if (moi.salleCourante)
        client.setQueryData(clesSalle.detail(moi.salleCourante.code), moi.salleCourante)
    },
  })
}
