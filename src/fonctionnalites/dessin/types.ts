// Moteur de dessin deterministe (JF-014) : types, constantes et validation des actions.
// Module PUR : aucun DOM, aucune dependance. Les regles sont dans docs/dessin.md (a refaire a l'identique ailleurs).

export const LARGEUR = 320
export const HAUTEUR = 240
export const NOMBRE_COULEURS = 16
/** Indice du fond (« blanc ») : sert aussi de gomme. */
export const COULEUR_FOND = 0
/** Diametre du pinceau, en cases, selon l'indice d'epaisseur (0 a 3). */
export const EPAISSEURS = [2, 4, 8, 16] as const
export const FORMES = ['carre', 'rond', 'triangle'] as const
/** Plafond de points d'un morceau de trait (le serveur plafonne aussi le trait entier a 500 points). */
export const MAX_POINTS_PAR_MORCEAU = 500

/** La grille : un octet par case (indice de palette 0 a 15), ligne par ligne de haut en bas. */
export type Grille = Uint8Array
export type Forme = (typeof FORMES)[number]
export type Point = readonly [number, number]

export interface ActionTrait {
  readonly op: 'trait'
  /** Les morceaux d'un meme trait portent le meme `id`. */
  readonly id: number | string
  readonly couleur: number
  readonly epaisseur: number
  readonly points: readonly Point[]
  /** Vrai sur le dernier morceau du trait. */
  readonly fin: boolean
}

export interface ActionForme {
  readonly op: 'forme'
  readonly forme: Forme
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
  readonly couleur: number
  readonly epaisseur: number
  readonly plein: boolean
}

export interface ActionRemplir {
  readonly op: 'remplir'
  readonly x: number
  readonly y: number
  readonly couleur: number
}

export interface ActionAnnuler {
  readonly op: 'annuler'
}

export type Action = ActionTrait | ActionForme | ActionRemplir | ActionAnnuler

const entier = (valeur: unknown, min: number, max: number): boolean =>
  typeof valeur === 'number' && Number.isInteger(valeur) && valeur >= min && valeur <= max
const colonne = (valeur: unknown) => entier(valeur, 0, LARGEUR - 1)
const ligne = (valeur: unknown) => entier(valeur, 0, HAUTEUR - 1)
const couleur = (valeur: unknown) => entier(valeur, 0, NOMBRE_COULEURS - 1)
const epaisseur = (valeur: unknown) => entier(valeur, 0, EPAISSEURS.length - 1)

function pointValide(point: unknown): boolean {
  return Array.isArray(point) && point.length === 2 && colonne(point[0]) && ligne(point[1])
}

/**
 * Une action que le moteur sait rejouer : champs du bon type, coordonnees ENTIERES dans la grille, couleur 0 a 15,
 * epaisseur 0 a 3. Le serveur refuse les autres (`ACTION_ILLEGALE`) ; le moteur les ignore, rien ne change.
 */
export function actionValide(action: unknown): action is Action {
  if (typeof action !== 'object' || action === null) return false
  const a = action as Record<string, unknown>
  switch (a.op) {
    case 'annuler':
      return true
    case 'remplir':
      return colonne(a.x) && ligne(a.y) && couleur(a.couleur)
    case 'forme':
      return (
        FORMES.includes(a.forme as Forme) &&
        colonne(a.x0) &&
        ligne(a.y0) &&
        colonne(a.x1) &&
        ligne(a.y1) &&
        couleur(a.couleur) &&
        epaisseur(a.epaisseur) &&
        typeof a.plein === 'boolean'
      )
    case 'trait':
      return (
        (typeof a.id === 'number' || (typeof a.id === 'string' && a.id !== '')) &&
        couleur(a.couleur) &&
        epaisseur(a.epaisseur) &&
        typeof a.fin === 'boolean' &&
        Array.isArray(a.points) &&
        a.points.length >= 1 &&
        a.points.length <= MAX_POINTS_PAR_MORCEAU &&
        a.points.every(pointValide)
      )
    default:
      return false
  }
}
