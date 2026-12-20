import type { Moi, Salle } from '../../api/types'

/** Ce qu'il faut faire quand un joueur reconnu arrive sur `/salle/<code>` (ticket JF-005, point 3). */
export type Arrivee =
  /** Il est deja dans cette salle : `moi` la rend complete, aucun appel de plus. */
  | { action: 'afficher'; salle: Salle }
  /** Il n'est dans aucune salle : on rejoint. */
  | { action: 'rejoindre' }
  /** Il est dans une AUTRE salle : on lui demande, on ne le sort jamais de sa salle a son insu. */
  | { action: 'choisir'; salleActuelle: string }

/** PURE : decide d'apres `moi` (lu frais) et le code de l'adresse (deja normalise). */
export function resoudreArrivee(moi: Moi, code: string): Arrivee {
  const courante = moi.salleCourante
  if (courante === null) return { action: 'rejoindre' }
  if (courante.code === code) return { action: 'afficher', salle: courante }
  return { action: 'choisir', salleActuelle: courante.code }
}
