import type { JoueurDansSalle } from '../../api/types'
import { t } from '../../i18n'

/**
 * PURE : ce qu'un lecteur d'ecran doit annoncer entre deux etats de la salle. Rien au premier etat (`avant` nul) : on
 * n'annonce pas ceux qui etaient deja la. On n'annonce jamais soi-meme.
 *
 * Un membre est reconnu par son `id` PUBLIC (il survit a un changement de pseudo, jamais a un depart suivi d'un retour) :
 * un `id` qui disparait est un depart, un `id` qui apparait une arrivee, un `id` dont le pseudo change un renommage.
 * Ordre : les departs, puis ce qui bouge dans l'ordre de la salle (arrivees et renommages).
 */
export function annoncesDeDifference(
  avant: readonly JoueurDansSalle[] | null,
  apres: readonly JoueurDansSalle[],
): string[] {
  if (avant === null) return []
  const annonces: string[] = []
  const ancien = new Map(avant.map((joueur) => [joueur.id, joueur]))
  const present = new Set(apres.map((joueur) => joueur.id))
  for (const parti of avant)
    if (!present.has(parti.id) && !parti.estMoi)
      annonces.push(t('salle.aQuitte', { pseudo: parti.pseudo }))
  for (const joueur of apres) {
    if (joueur.estMoi) continue
    const avantLui = ancien.get(joueur.id)
    if (avantLui === undefined) annonces.push(t('salle.aRejoint', { pseudo: joueur.pseudo }))
    else if (avantLui.pseudo !== joueur.pseudo)
      annonces.push(t('salle.aRenomme', { ancien: avantLui.pseudo, nouveau: joueur.pseudo }))
  }
  return annonces
}
