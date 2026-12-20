import { useQueryClient } from '@tanstack/vue-query'
import { ref, type Ref } from 'vue'

import { ErreurApi } from '../../api/erreurs'
import { optionsMoi } from '../session/requetes'
import { resoudreArrivee } from './arrivee'
import { estCodeSalleValide } from './code'
import { enregistrerSalle, useRejoindreSalleMutation } from './requetes'

export type EtatArrivee =
  /** « On t'installe dans la salle… » : `moi` puis, si besoin, `rejoindre`. */
  | { nom: 'chargement' }
  /** Le joueur est dans la salle : l'ecran de la salle prend le relais. */
  | { nom: 'salle' }
  /** Il est dans une autre salle : on lui demande. */
  | { nom: 'choix'; salleActuelle: string }
  /** `PSEUDO_DEJA_PRIS` (ou pseudo refuse) : le formulaire du pseudo, en place. */
  | { nom: 'pseudoPris'; erreur: ErreurApi }
  /** Tout le reste : un panneau, avec ses boutons. */
  | { nom: 'erreur'; erreur: unknown }

/**
 * Arrivee d'un joueur RECONNU sur `/salle/<code>` (ticket JF-005 point 3) : un `GET /moi` frais (relu au-dela de 5 s),
 * puis afficher / rejoindre / demander. Seule la page, une fois chargee, envoie le `POST` : le simple `GET` de l'adresse
 * par un robot d'apercu ne rejoint rien. Un double appel pendant qu'un autre court est ignore (un double toucher = un POST).
 */
export function useArrivee(code: Ref<string>) {
  const client = useQueryClient()
  const rejoindreMutation = useRejoindreSalleMutation()
  const etat = ref<EtatArrivee>({ nom: 'chargement' })
  const occupe = ref(false)
  let enCours = false

  async function arriver(): Promise<void> {
    if (enCours) return
    enCours = true
    const visee = code.value
    // Un code qui n'a pas la forme du contrat n'existe pas : AUCUN appel (le plafond des essais de code inconnu est par adresse).
    if (!estCodeSalleValide(visee)) {
      etat.value = { nom: 'erreur', erreur: new ErreurApi('SALLE_INTROUVABLE', 404) }
      enCours = false
      return
    }
    etat.value = { nom: 'chargement' }
    try {
      const moi = await client.fetchQuery({ ...optionsMoi(), staleTime: 5000 })
      const decision = resoudreArrivee(moi, visee)
      if (decision.action === 'afficher') {
        enregistrerSalle(client, decision.salle)
        etat.value = { nom: 'salle' }
      } else if (decision.action === 'choisir') {
        etat.value = { nom: 'choix', salleActuelle: decision.salleActuelle }
      } else {
        enCours = false
        await rejoindre()
      }
    } catch (erreur) {
      etat.value = { nom: 'erreur', erreur }
    } finally {
      enCours = false
    }
  }

  /** `pseudo` seulement pour corriger un `PSEUDO_DEJA_PRIS` : meme joueur, meme uuid, aucun `POST /joueurs`. */
  async function rejoindre(pseudo?: string): Promise<void> {
    if (enCours) return
    enCours = true
    occupe.value = true
    if (pseudo === undefined) etat.value = { nom: 'chargement' }
    try {
      await rejoindreMutation.mutateAsync({
        code: code.value,
        ...(pseudo === undefined ? {} : { pseudo }),
      })
      etat.value = { nom: 'salle' }
    } catch (erreur) {
      const pseudoARefaire =
        erreur instanceof ErreurApi &&
        (erreur.code === 'PSEUDO_DEJA_PRIS' ||
          (pseudo !== undefined && erreur.code === 'PSEUDO_INVALIDE'))
      etat.value = pseudoARefaire ? { nom: 'pseudoPris', erreur } : { nom: 'erreur', erreur }
    } finally {
      enCours = false
      occupe.value = false
    }
  }

  return { etat, occupe, arriver, rejoindre }
}
