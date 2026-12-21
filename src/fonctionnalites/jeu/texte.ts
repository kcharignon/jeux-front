import type { Jeu } from '../../api/types'
import { t } from '../../i18n'
import type { RegleDeLancement } from './lancement'

/** La phrase qui dit pourquoi on ne peut pas lancer (`null` quand on peut). Les nombres viennent du catalogue. */
export function explicationDeLancement(
  jeu: Pick<Jeu, 'joueursMin' | 'joueursMax'>,
  regle: RegleDeLancement,
): string | null {
  if (regle === 'trop-peu') return t('jeu.pasAssez', { n: jeu.joueursMin })
  if (regle === 'trop') return t('jeu.tropDeJoueurs', { n: jeu.joueursMax })
  return null
}
