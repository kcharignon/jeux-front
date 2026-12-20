import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'

import { effacerIdJoueur, lireIdJoueur } from './stockage'

export type StatutSession = 'inconnu' | 'anonyme' | 'joueur'

/**
 * Reflet reactif du stockage (ADR 0003 point 3) : `localStorage` reste la source de verite, ce store ne garde JAMAIS l'uuid.
 * - `inconnu` : au demarrage, tant qu'on n'a pas lu le stockage (et, s'il y a un uuid, relu `moi`) ;
 * - `anonyme` : aucun uuid ; - `joueur` : un uuid est stocke.
 */
export const useSessionStore = defineStore('session', () => {
  const statut = ref<StatutSession>('inconnu')
  /** Vrai quand le back a dit « on ne te reconnait plus » (401) : l'ecran du pseudo l'explique. */
  const sessionExpiree = ref(false)
  /** Erreur du premier `moi` autre qu'un 401 (reseau, 429, 5xx) : l'uuid est GARDE, l'ecran propose « Reessayer ». */
  const erreurDemarrage = shallowRef<unknown>(null)

  /** Releve le stockage : un uuid valide = joueur, sinon anonyme. */
  function synchroniser(): void {
    if (lireIdJoueur() !== null) {
      statut.value = 'joueur'
      sessionExpiree.value = false
    } else {
      statut.value = 'anonyme'
    }
  }

  /**
   * Seule fin de session : le back a repondu 401 NON_AUTHENTIFIE a une requete portant `idUtilise`.
   * Traitement unique : si le stockage ne contient plus cet uuid (autre requete deja traitee, autre onglet, nouveau joueur),
   * on ne fait rien. Rend vrai quand la session vient de se terminer.
   */
  function oublierJoueur(idUtilise: string | null): boolean {
    if (idUtilise === null || lireIdJoueur() !== idUtilise) return false
    effacerIdJoueur()
    statut.value = 'anonyme'
    sessionExpiree.value = true
    return true
  }

  return { statut, sessionExpiree, erreurDemarrage, synchroniser, oublierJoueur }
})
