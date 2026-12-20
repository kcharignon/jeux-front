import { EPAISSEURS, HAUTEUR, LARGEUR, type Grille } from './types'

/** Cases `debut` a `fin` incluses ; vide quand `debut > fin`. */
export interface Intervalle {
  readonly debut: number
  readonly fin: number
}

/** Racine carree entiere (plus grand r tel que r² ≤ m), sans dependre de l'arrondi des flottants. */
export function racineEntiere(m: number): number {
  let r = Math.floor(Math.sqrt(m))
  while (r * r > m) r--
  while ((r + 1) * (r + 1) <= m) r++
  return r
}

/**
 * Ligne `j` (0 = haut) d'un disque de diametre `d`, centre dans un carre de cote `n` (d ≤ n) : les colonnes `i` telles que
 * (2i+1−n)² + (2j+1−n)² ≤ d². Coordonnees doublees : tout est entier, le centre tombe entre deux cases quand `n` est pair.
 */
export function intervalleDisque(n: number, j: number, d: number): Intervalle {
  const v = 2 * j + 1 - n
  const m = d * d - v * v
  if (m < 0) return { debut: 1, fin: 0 }
  const r = racineEntiere(m)
  return { debut: (n - r) >> 1, fin: (n - 1 + r) >> 1 }
}

/**
 * Les lignes de chaque pinceau, calculees une fois : le pinceau d'epaisseur `e` est le disque de diametre EPAISSEURS[e].
 * Deux tableaux d'entiers par pinceau (premiere et derniere colonne de chaque ligne) : c'est la boucle la plus chaude.
 */
const PINCEAUX = EPAISSEURS.map((d) => {
  const lignes = Array.from({ length: d }, (_, j) => intervalleDisque(d, j, d))
  return {
    debuts: Int32Array.from(lignes, (ligne) => ligne.debut),
    fins: Int32Array.from(lignes, (ligne) => ligne.fin),
  }
})

/** Colore l'intervalle `[debut, fin]` de la ligne `y`, rogne a la grille. */
export function colorerIntervalle(
  grille: Grille,
  y: number,
  debut: number,
  fin: number,
  couleur: number,
): void {
  if (y < 0 || y >= HAUTEUR) return
  const base = y * LARGEUR
  const a = base + Math.max(debut, 0)
  const b = base + Math.min(fin, LARGEUR - 1)
  // Un appel a `fill` coute plus cher que quelques ecritures : une boucle pour les intervalles courts.
  if (b - a < 24) for (let k = a; k <= b; k++) grille[k] = couleur
  else if (a <= b) grille.fill(couleur, a, b + 1)
}

/**
 * Pose le pinceau sur la case (x, y). Le pinceau de diametre `d` occupe les colonnes x−⌊d/2⌋ a x−⌊d/2⌋+d−1 (et pareil en y) :
 * pour un diametre pair, la case visee est celle du bas et de la droite du centre.
 */
export function estamper(
  grille: Grille,
  x: number,
  y: number,
  epaisseur: number,
  couleur: number,
): void {
  const pinceau = PINCEAUX[epaisseur]
  if (pinceau === undefined) return
  const { debuts, fins } = pinceau
  const ox = x - (debuts.length >> 1)
  const oy = y - (debuts.length >> 1)
  for (let j = 0; j < debuts.length; j++) {
    const ligne = oy + j
    if (ligne < 0 || ligne >= HAUTEUR) continue
    const base = ligne * LARGEUR
    const fin = Math.min(ox + (fins[j] as number), LARGEUR - 1)
    // Boucle simple : les intervalles sont courts, `fill` y coute plus cher que l'ecriture.
    for (let k = base + Math.max(ox + (debuts[j] as number), 0); k <= base + fin; k++) {
      grille[k] = couleur
    }
  }
}

// Bornes de chaque ligne pendant qu'un segment se trace (reutilisees d'un segment a l'autre).
const PLUS_A_GAUCHE = new Int32Array(HAUTEUR)
const PLUS_A_DROITE = new Int32Array(HAUTEUR)

/**
 * Segment de Bresenham de (x0, y0) a (x1, y1), les deux bouts inclus, le pinceau pose sur chaque case : le resultat est
 * l'UNION des pinceaux poses sur les cases du segment. Les cases du segment se suivent (d'une case a sa voisine, 8 voisins) et
 * chaque ligne du pinceau contient les deux colonnes du milieu : sur une ligne de la grille, les pinceaux qui la touchent se
 * recouvrent de proche en proche et leur union est un seul intervalle. On ne garde donc, par ligne, que la colonne la plus a
 * gauche et la plus a droite touchees, puis on colore chaque ligne d'un coup (meme resultat, bien moins d'ecritures).
 */
export function tracerSegment(
  grille: Grille,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  epaisseur: number,
  couleur: number,
): void {
  const pinceau = PINCEAUX[epaisseur]
  if (pinceau === undefined) return
  const { debuts, fins } = pinceau
  const moitie = debuts.length >> 1
  const premiere = Math.max(Math.min(y0, y1) - moitie, 0)
  const derniere = Math.min(Math.max(y0, y1) - moitie + debuts.length - 1, HAUTEUR - 1)
  for (let ligne = premiere; ligne <= derniere; ligne++) {
    PLUS_A_GAUCHE[ligne] = LARGEUR
    PLUS_A_DROITE[ligne] = -1
  }

  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let erreur = dx + dy
  let x = x0
  let y = y0
  for (;;) {
    const ox = x - moitie
    for (let j = 0; j < debuts.length; j++) {
      const ligne = y - moitie + j
      if (ligne < 0 || ligne >= HAUTEUR) continue
      const gauche = ox + (debuts[j] as number)
      const droite = ox + (fins[j] as number)
      if (gauche < (PLUS_A_GAUCHE[ligne] as number)) PLUS_A_GAUCHE[ligne] = gauche
      if (droite > (PLUS_A_DROITE[ligne] as number)) PLUS_A_DROITE[ligne] = droite
    }
    if (x === x1 && y === y1) break
    const e2 = 2 * erreur
    if (e2 >= dy) {
      erreur += dy
      x += sx
    }
    if (e2 <= dx) {
      erreur += dx
      y += sy
    }
  }

  for (let ligne = premiere; ligne <= derniere; ligne++) {
    colorerIntervalle(
      grille,
      ligne,
      PLUS_A_GAUCHE[ligne] as number,
      PLUS_A_DROITE[ligne] as number,
      couleur,
    )
  }
}

/**
 * Trace un trait donne par ses points a plat (x0, y0, x1, y1, …) : seulement ce que les points a partir de l'indice `depuis`
 * ajoutent (le segment qui relie le dernier ancien point au premier nouveau, puis les suivants). Un trait d'un seul point
 * est un tampon. Peindre morceau par morceau donne la meme grille que peindre le trait entier (meme couleur : l'union).
 */
export function tracerTrait(
  grille: Grille,
  points: readonly number[],
  depuis: number,
  epaisseur: number,
  couleur: number,
): void {
  const nombre = points.length >> 1
  if (nombre === 1) {
    estamper(grille, points[0] as number, points[1] as number, epaisseur, couleur)
    return
  }
  for (let k = Math.max(depuis, 1); k < nombre; k++) {
    tracerSegment(
      grille,
      points[2 * k - 2] as number,
      points[2 * k - 1] as number,
      points[2 * k] as number,
      points[2 * k + 1] as number,
      epaisseur,
      couleur,
    )
  }
}
