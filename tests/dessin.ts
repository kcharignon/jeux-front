import {
  HAUTEUR,
  LARGEUR,
  type ActionAnnuler,
  type ActionForme,
  type ActionRemplir,
  type ActionTrait,
  type Forme,
  type Grille,
  type Point,
} from '../src/fonctionnalites/dessin/types'

// Aides des tests du moteur de dessin : grille vierge, lecture en texte, fabrique d'actions.

export const grilleVierge = (): Grille => new Uint8Array(LARGEUR * HAUTEUR)

/** Un rectangle de la grille en texte : « . » pour le fond, sinon l'indice de couleur en hexadecimal (1 a f). */
export function enTexte(grille: Grille, x: number, y: number, largeur: number, hauteur: number) {
  const lignes: string[] = []
  for (let j = y; j < y + hauteur; j++) {
    let ligne = ''
    for (let i = x; i < x + largeur; i++) {
      const couleur = grille[j * LARGEUR + i] as number
      ligne += couleur === 0 ? '.' : couleur.toString(16)
    }
    lignes.push(ligne)
  }
  return lignes
}

/** Le nombre de cases qui ne sont pas du fond. */
export const casesColorees = (grille: Grille): number => grille.filter((c) => c !== 0).length

/** Colore une case a la main (pose de murs pour les tests de remplissage). */
export function poser(grille: Grille, x: number, y: number, couleur: number): void {
  grille[y * LARGEUR + x] = couleur
}

export const trait = (
  points: readonly Point[],
  options: Partial<Pick<ActionTrait, 'id' | 'couleur' | 'epaisseur' | 'fin'>> = {},
): ActionTrait => ({
  op: 'trait',
  id: 1,
  couleur: 1,
  epaisseur: 0,
  fin: true,
  ...options,
  points,
})

export const forme = (
  nom: Forme,
  [x0, y0]: Point,
  [x1, y1]: Point,
  options: Partial<Pick<ActionForme, 'couleur' | 'epaisseur' | 'plein'>> = {},
): ActionForme => ({
  op: 'forme',
  forme: nom,
  x0,
  y0,
  x1,
  y1,
  couleur: 1,
  epaisseur: 0,
  plein: true,
  ...options,
})

export const remplir = (x: number, y: number, couleur: number): ActionRemplir => ({
  op: 'remplir',
  x,
  y,
  couleur,
})

export const annuler: ActionAnnuler = { op: 'annuler' }

/** Un generateur pseudo-aleatoire a graine (mulberry32) : les tests rejouent toujours les memes tirages. */
export function aleatoire(graine: number): (borne: number) => number {
  let etat = graine >>> 0
  return (borne) => {
    etat = (etat + 0x6d2b79f5) >>> 0
    let t = etat
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * borne)
  }
}
