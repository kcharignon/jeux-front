import { peindreForme } from './formes'
import { tracerTrait } from './pinceau'
import { actionValide, type Action, type Grille } from './types'

/**
 * L'apercu d'une action en cours de geste : copie `base` dans `destination` puis y peint `action` SANS rien changer a `base`
 * (le dessinateur voit son trait avant qu'il soit envoye, ou la forme qu'il tire du doigt). Un trait est peint en entier a
 * partir de ses points ; les autres actions (remplir, annuler) n'ont pas d'apercu. Une action illegale ne change rien.
 */
export function apercuAction(base: Grille, action: Action | null, destination: Grille): Grille {
  destination.set(base)
  if (action === null || !actionValide(action)) return destination
  if (action.op === 'forme') peindreForme(destination, action)
  else if (action.op === 'trait') {
    tracerTrait(destination, action.points.flat(), 0, action.epaisseur, action.couleur)
  }
  return destination
}
