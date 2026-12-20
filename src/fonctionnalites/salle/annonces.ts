import type { JoueurDansSalle } from '../../api/types'
import { t } from '../../i18n'

/**
 * PURE : ce qu'un lecteur d'ecran doit annoncer entre deux lectures de la salle. Le pseudo sert de cle (unique dans la salle).
 * Rien a la premiere lecture (`avant` nul) : on n'annonce pas ceux qui etaient deja la. On n'annonce jamais soi-meme.
 */
export function annoncesDeDifference(
  avant: readonly JoueurDansSalle[] | null,
  apres: readonly JoueurDansSalle[],
): string[] {
  if (avant === null) return []
  const pseudosAvant = new Set(avant.map((joueur) => joueur.pseudo))
  const pseudosApres = new Set(apres.map((joueur) => joueur.pseudo))
  const arrives = apres.filter((joueur) => !pseudosAvant.has(joueur.pseudo) && !joueur.estMoi)
  const partis = avant.filter((joueur) => !pseudosApres.has(joueur.pseudo) && !joueur.estMoi)
  return [
    ...arrives.map((joueur) => t('salle.aRejoint', { pseudo: joueur.pseudo })),
    ...partis.map((joueur) => t('salle.aQuitte', { pseudo: joueur.pseudo })),
  ]
}
