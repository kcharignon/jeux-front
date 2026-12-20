import { HAUTEUR, LARGEUR, type Grille } from './types'

/**
 * Pot de peinture : remplace par `couleur` toute la zone de cases connectees (4 voisins : haut, bas, gauche, droite) qui ont
 * EXACTEMENT la couleur de la case (x, y). Sans effet si cette case a deja `couleur`. La zone est unique : n'importe quel
 * algorithme de remplissage donne le meme resultat ; celui-ci est iteratif (par lignes), sans recursion.
 */
export function remplirZone(grille: Grille, x: number, y: number, couleur: number): void {
  const cible = grille[y * LARGEUR + x]
  if (cible === couleur) return
  const pile: number[] = [x, y]
  while (pile.length > 0) {
    const ligne = pile.pop() as number
    const colonne = pile.pop() as number
    const base = ligne * LARGEUR
    if (grille[base + colonne] !== cible) continue
    // Le plus long segment de la ligne qui contient la graine, rempli d'un coup.
    let gauche = base + colonne
    while (gauche > base && grille[gauche - 1] === cible) gauche--
    let droite = base + colonne
    while (droite < base + LARGEUR - 1 && grille[droite + 1] === cible) droite++
    grille.fill(couleur, gauche, droite + 1)
    // Une graine par suite de cases a remplir dans la ligne du dessus et dans celle du dessous : la premiere de la suite.
    for (let voisine = ligne - 1; voisine <= ligne + 1; voisine += 2) {
      if (voisine < 0 || voisine >= HAUTEUR) continue
      const decalage = (voisine - ligne) * LARGEUR
      let dansUneSuite = false
      for (let k = gauche; k <= droite; k++) {
        const meme = grille[k + decalage] === cible
        if (meme && !dansUneSuite) pile.push(k - base, voisine)
        dansUneSuite = meme
      }
    }
  }
}
