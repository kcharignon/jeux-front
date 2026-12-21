import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'

import type { Salle } from '../../api/types'
import type { Action } from '../dessin'
import type { RaisonAbandon } from './client'
import { tempsReel } from './instance'
import type { EtatPartie } from './suiviPartie'
import { SuiviSalle, type ConnexionSalle, type EtatSuivi } from './suiviSalle'

/** Une coupure plus courte que cela ne se voit pas (ADR 0004 point 11) : le bandeau n'apparait qu'apres. */
export const DELAI_BANDEAU_MS = 2000

/**
 * La salle en direct, pour l'ecran : un store qui regarde `SuiviSalle` (toute la logique est la-bas, sans Vue).
 *
 * - Source de verite AFFICHEE des qu'elle a un etat ; la lecture reguliere (REST) ne sert que de repli : elle alimente le
 *   store (`integrerLecture`) mais le store ne prend que du plus recent.
 * - Sans temps reel (tests de composants, pas de WebSocket) il reste « indisponible » et la lecture reguliere fait tout.
 * - Une seule salle suivie a la fois ; `suivre` de la meme salle ne fait rien (l'ecran de salle et l'ecran de jeu la partagent).
 */
export const useSalleDirecteStore = defineStore('salleDirecte', () => {
  const code = ref<string | null>(null)
  const etat = shallowRef<EtatSuivi | null>(null)
  let suivi: SuiviSalle | null = null
  let retirerEcoutes: (() => void) | null = null
  let minuteurBandeau: ReturnType<typeof setTimeout> | undefined

  const actif = computed(() => etat.value !== null)
  const salle = computed<Salle | null>(() => etat.value?.salle ?? null)
  /** `indisponible` : pas de temps reel (rien a montrer, la lecture reguliere fait tout). */
  const connexion = computed<ConnexionSalle | 'indisponible'>(
    () => etat.value?.connexion ?? 'indisponible',
  )
  const enDirect = computed(() => connexion.value === 'direct')
  const enReconnexion = computed(() => connexion.value === 'reconnexion')
  /** « On te reconnecte… » : seulement quand la coupure dure (plus de 2 secondes), jamais en un clignotement. */
  const bandeauReconnexion = ref(false)
  watch(enReconnexion, (en) => {
    clearTimeout(minuteurBandeau)
    if (en) minuteurBandeau = setTimeout(() => (bandeauReconnexion.value = true), DELAI_BANDEAU_MS)
    else bandeauReconnexion.value = false
  })
  /** Identifiants publics des membres connectes ; `null` quand on ne sait pas (pas en direct). */
  const presents = computed(() => etat.value?.presents ?? null)
  const raisonAbandon = computed<RaisonAbandon | null>(() => etat.value?.raisonAbandon ?? null)
  /** Le serveur dit : cette salle n'existe plus, ou tu n'en fais plus partie. */
  const perte = computed(() => etat.value?.perte ?? null)
  /** Ce joueur a quitte la salle depuis un autre onglet. */
  const parti = computed(() => etat.value?.parti ?? false)
  /** La partie suivie sur l'ecran de jeu (la vue du joueur, le dessin, le temps), `null` quand on n'en suit pas. */
  const partie = computed<EtatPartie | null>(() => etat.value?.partie ?? null)

  function ecouterLeReseau(courant: SuiviSalle): () => void {
    const reveiller = () => courant.reveiller()
    const siVisible = () => {
      if (document.visibilityState === 'visible') courant.reveiller()
    }
    globalThis.addEventListener('online', reveiller)
    document.addEventListener('visibilitychange', siVisible)
    return () => {
      globalThis.removeEventListener('online', reveiller)
      document.removeEventListener('visibilitychange', siVisible)
    }
  }

  /**
   * Suit la salle `codeSalle`. `salleInitiale` : ce que la lecture REST en sait (l'ecran n'attend pas le WebSocket pour
   * s'afficher). Rend faux quand il n'y a pas de temps reel (rien n'est fait). Deja suivie : ne fait rien.
   */
  function suivre(codeSalle: string, salleInitiale: Salle | null): boolean {
    if (suivi !== null && code.value === codeSalle) return true
    arreter()
    const fabrique = tempsReel()
    if (fabrique === null) return false
    code.value = codeSalle
    const courant = new SuiviSalle(codeSalle, salleInitiale, fabrique, (suivant) => {
      // Un suivi arrete depuis ne dit plus rien.
      if (suivi === courant) etat.value = suivant
    })
    suivi = courant
    etat.value = courant.etat
    retirerEcoutes = ecouterLeReseau(courant)
    courant.demarrer()
    return true
  }

  /** Une lecture REST de la salle : prise seulement si elle est plus recente que ce que le direct sait. */
  function integrerLecture(lue: Salle): void {
    suivi?.integrerLecture(lue)
  }

  /** « Reessayer » apres un abandon (trop d'onglets ouverts). */
  function relancer(): void {
    suivi?.relancer()
  }

  /** Suit la partie de la salle (apres `suivre`) : `game.join` maintenant et a chaque reprise. Deja suivie : ne fait rien. */
  function suivrePartie(partieId: string): void {
    suivi?.suivrePartie(partieId)
  }

  /** On quitte l'ecran de jeu : `game.leave`, rien de la partie n'est gardee. */
  function quitterPartie(): void {
    suivi?.quitterPartie()
  }

  /** La partie est finie : on ne la suit plus, sa derniere vue (le classement) reste montree. */
  function figerPartie(): void {
    suivi?.figerPartie()
  }

  const choisirMot = (mot: string): boolean => suivi?.choisirMot(mot) ?? false
  const deviner = (texte: string): boolean => suivi?.deviner(texte) ?? false
  const dessiner = (action: Action): void => suivi?.dessiner(action)

  /** Rend la connexion : on quitte la salle, on change de salle, on n'est plus la. */
  function arreter(): void {
    clearTimeout(minuteurBandeau)
    bandeauReconnexion.value = false
    retirerEcoutes?.()
    retirerEcoutes = null
    suivi?.arreter()
    suivi = null
    code.value = null
    etat.value = null
  }

  return {
    code,
    actif,
    salle,
    connexion,
    enDirect,
    enReconnexion,
    bandeauReconnexion,
    presents,
    raisonAbandon,
    perte,
    parti,
    partie,
    suivre,
    suivrePartie,
    quitterPartie,
    figerPartie,
    choisirMot,
    deviner,
    dessiner,
    integrerLecture,
    relancer,
    arreter,
  }
})
