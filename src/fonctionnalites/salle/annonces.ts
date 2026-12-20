import type { JoueurDansSalle } from '../../api/types'
import { t } from '../../i18n'

/**
 * Pseudos qui n'ont pas change entre deux lectures, dans l'ordre : la plus longue suite commune. Ce sont les « ancres »
 * qui disent qui est reste ; ce qui bouge se lit entre deux ancres.
 */
function ancres(
  avant: readonly JoueurDansSalle[],
  apres: readonly JoueurDansSalle[],
): [number, number][] {
  const longueur: number[][] = Array.from({ length: avant.length + 1 }, () =>
    Array<number>(apres.length + 1).fill(0),
  )
  for (let i = avant.length - 1; i >= 0; i--) {
    for (let j = apres.length - 1; j >= 0; j--) {
      longueur[i]![j] =
        avant[i]!.pseudo === apres[j]!.pseudo
          ? longueur[i + 1]![j + 1]! + 1
          : Math.max(longueur[i + 1]![j]!, longueur[i]![j + 1]!)
    }
  }
  const paires: [number, number][] = []
  let i = 0
  let j = 0
  while (i < avant.length && j < apres.length) {
    if (avant[i]!.pseudo === apres[j]!.pseudo) {
      paires.push([i, j])
      i++
      j++
    } else if (longueur[i + 1]![j]! >= longueur[i]![j + 1]!) i++
    else j++
  }
  return paires
}

/**
 * PURE : ce qu'un lecteur d'ecran doit annoncer entre deux lectures de la salle. Rien a la premiere lecture (`avant` nul) :
 * on n'annonce pas ceux qui etaient deja la. On n'annonce jamais soi-meme.
 *
 * Le pseudo PEUT changer (changer de pseudo) : il ne sert donc pas d'identite. L'ordre d'arrivee, lui, ne bouge jamais.
 * Entre deux pseudos inchanges, ce qui a disparu et ce qui est apparu AU MEME ENDROIT est un changement de pseudo ;
 * ce qui reste en trop d'un cote est un depart, de l'autre une arrivee. (Un depart et une arrivee dans la meme fenetre de
 * 3 s, a la meme place, se lisent comme un changement de pseudo : l'ordre d'arrivee ne permet pas de les distinguer.)
 */
export function annoncesDeDifference(
  avant: readonly JoueurDansSalle[] | null,
  apres: readonly JoueurDansSalle[],
): string[] {
  if (avant === null) return []
  const annonces: string[] = []
  const bornes: [number, number][] = [...ancres(avant, apres), [avant.length, apres.length]]
  let debutAvant = 0
  let debutApres = 0
  for (const [finAvant, finApres] of bornes) {
    const retires = avant.slice(debutAvant, finAvant)
    const ajoutes = apres.slice(debutApres, finApres)
    const communs = Math.min(retires.length, ajoutes.length)
    for (let k = 0; k < communs; k++) {
      const ancien = retires[k]!
      const nouveau = ajoutes[k]!
      if (!ancien.estMoi && !nouveau.estMoi)
        annonces.push(t('salle.aRenomme', { ancien: ancien.pseudo, nouveau: nouveau.pseudo }))
    }
    for (const parti of retires.slice(communs))
      if (!parti.estMoi) annonces.push(t('salle.aQuitte', { pseudo: parti.pseudo }))
    for (const arrive of ajoutes.slice(communs))
      if (!arrive.estMoi) annonces.push(t('salle.aRejoint', { pseudo: arrive.pseudo }))
    debutAvant = finAvant + 1
    debutApres = finApres + 1
  }
  return annonces
}
