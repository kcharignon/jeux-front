import { computed, type ComputedRef, type Ref, ref, watch } from 'vue'

import type { Salle } from '../../api/types'

export type EcranDeSalle = 'salle' | 'jeu' | 'fin'

export interface OptionsEcranDeJeu {
  /** La salle suivie (direct ou lecture), `null` tant qu'on ne la connait pas. */
  salle: Readonly<Ref<Salle | null>>
  /** Le joueur est installe dans la salle (arrivee finie, pas parti). */
  pret: Readonly<Ref<boolean>>
  /** L'adresse est celle de l'ecran de jeu (`/salle/<code>/jeu`). */
  surEcranDeJeu: Readonly<Ref<boolean>>
  aller: (ecran: 'salle' | 'jeu', maniere: 'push' | 'replace') => void
}

/**
 * Qui voit quoi autour d'une partie : la salle, l'ecran de jeu, ou « la partie est finie ». Trois regles, qui tiennent
 * toutes dans UN seul observateur (l'ordre des decisions ne depend jamais de l'ordre de creation de plusieurs) :
 *  1. A l'ARRIVEE (premiere salle connue : lien, rechargement, arrivee tardive) : une partie en cours amene a l'ecran de
 *     jeu ; un ecran de jeu sans partie ramene a la salle. Remplacement d'adresse, jamais un empilement.
 *  2. Une partie LANCEE pendant qu'on est la (`null` -> partie) amene a l'ecran de jeu, pour tous. Le retour a la salle,
 *     lui, est un choix du joueur : une partie en cours ne l'y reprend pas (il a « Retour dans la partie »).
 *  3. Une partie qui FINIT pendant qu'on regarde l'ecran de jeu y reste, sur « La partie est finie » (on connait son jeu,
 *     pour « Rejouer »). Sortir de l'ecran de jeu efface cette fin.
 */
export function useEcranDeJeu(options: OptionsEcranDeJeu): {
  ecran: ComputedRef<EcranDeSalle>
  /** Identifiant du jeu de la partie qui vient de finir sous nos yeux, sinon `null`. */
  jeuTermine: Ref<string | null>
} {
  const jeuTermine = ref<string | null>(null)
  let arrivee = false

  watch(
    () => ({
      pret: options.pret.value && options.salle.value !== null,
      partie: options.salle.value?.partie?.id ?? null,
      jeu: options.salle.value?.partie?.jeu ?? null,
      surJeu: options.surEcranDeJeu.value,
    }),
    (maintenant, avant) => {
      if (!maintenant.surJeu) jeuTermine.value = null
      if (!maintenant.pret) {
        arrivee = false
        return
      }
      if (!arrivee) {
        arrivee = true
        if (maintenant.partie !== null && !maintenant.surJeu) options.aller('jeu', 'replace')
        else if (maintenant.partie === null && maintenant.surJeu) options.aller('salle', 'replace')
        return
      }
      if (maintenant.partie !== null) {
        jeuTermine.value = null
        if (avant?.partie === null && !maintenant.surJeu) options.aller('jeu', 'push')
      } else if (maintenant.surJeu) {
        if (avant?.partie != null) jeuTermine.value = avant.jeu
        else if (jeuTermine.value === null) options.aller('salle', 'replace')
      }
    },
    { immediate: true },
  )

  const ecran = computed<EcranDeSalle>(() => {
    if (!options.surEcranDeJeu.value) return 'salle'
    if (options.salle.value?.partie) return 'jeu'
    return jeuTermine.value === null ? 'salle' : 'fin'
  })

  return { ecran, jeuTermine }
}
