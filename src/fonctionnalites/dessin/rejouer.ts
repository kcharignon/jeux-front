import { peindreForme } from './formes'
import { tracerTrait } from './pinceau'
import { remplirZone } from './remplissage'
import {
  actionValide,
  COULEUR_FOND,
  HAUTEUR,
  LARGEUR,
  type ActionForme,
  type ActionRemplir,
  type Grille,
} from './types'

// Un « dessin » est l'unite d'annulation : un trait entier (tous ses morceaux), une forme, un remplissage.
interface Trait {
  readonly type: 'trait'
  readonly id: number | string
  readonly couleur: number
  readonly epaisseur: number
  /** Les points a plat : x0, y0, x1, y1, … */
  readonly points: number[]
  /** Faux apres le morceau marque `fin` : un morceau suivant du meme `id` commence alors un nouveau trait. */
  ouvert: boolean
}
type Operation =
  | Trait
  | (ActionForme & { readonly type: 'forme' })
  | (ActionRemplir & { readonly type: 'remplir' })

function peindre(grille: Grille, dessin: Operation): void {
  if (dessin.type === 'trait') {
    tracerTrait(grille, dessin.points, 0, dessin.epaisseur, dessin.couleur)
  } else if (dessin.type === 'forme') {
    peindreForme(grille, dessin)
  } else {
    remplirZone(grille, dessin.x, dessin.y, dessin.couleur)
  }
}

/** Une copie de la grille est gardee toutes les PAS operations : annuler repart de la plus proche au lieu de tout rejouer. */
const PAS = 16

/**
 * Le dessin d'une manche : on lui donne les actions une a une (`appliquer`) et `grille` reste a jour. Les clients et le back
 * qui rejouent la meme liste obtiennent la meme grille, case pour case (docs/dessin.md).
 */
export class Dessin {
  /** La grille courante (LARGEUR × HAUTEUR octets) : a lire seulement, ne pas la modifier de l'exterieur. */
  readonly grille: Grille = new Uint8Array(LARGEUR * HAUTEUR)
  private readonly pile: Operation[] = []
  /** `reprises[k - 1]` : la grille apres les k × PAS premieres operations (toutes terminees : seule la derniere operation peut etre ouverte). */
  private readonly reprises: Grille[] = []

  /** Nombre de dessins qu'on peut encore annuler. */
  get annulables(): number {
    return this.pile.length
  }

  /**
   * Rejoue une action. Rend `false` (et ne change rien) si l'action est illegale : mal formee ou hors grille (le serveur la
   * refuse aussi). `annuler` sans dessin est legale et sans effet.
   */
  appliquer(action: unknown): boolean {
    if (!actionValide(action)) return false
    switch (action.op) {
      case 'trait': {
        const dernier = this.pile.at(-1)
        const suite = dernier?.type === 'trait' && dernier.ouvert && dernier.id === action.id
        const trait: Trait = suite
          ? dernier
          : {
              type: 'trait',
              id: action.id,
              couleur: action.couleur,
              epaisseur: action.epaisseur,
              points: [],
              ouvert: true,
            }
        const depuis = trait.points.length >> 1
        for (const [x, y] of action.points) trait.points.push(x, y)
        trait.ouvert = !action.fin
        if (!suite) {
          this.prendreReprise()
          this.pile.push(trait)
        }
        tracerTrait(this.grille, trait.points, depuis, trait.epaisseur, trait.couleur)
        break
      }
      case 'forme':
        this.empiler({ ...action, type: 'forme' })
        break
      case 'remplir':
        this.empiler({ ...action, type: 'remplir' })
        break
      case 'annuler':
        if (this.pile.pop() !== undefined) this.reconstruire()
        break
    }
    return true
  }

  private empiler(dessin: Operation): void {
    this.prendreReprise()
    this.pile.push(dessin)
    peindre(this.grille, dessin)
  }

  /** Avant d'ajouter l'operation numero k × PAS + 1 : la grille actuelle est celle des k × PAS premieres, toutes terminees. */
  private prendreReprise(): void {
    const n = this.pile.length
    if (n > 0 && n % PAS === 0 && this.reprises.length < n / PAS)
      this.reprises.push(this.grille.slice())
  }

  /**
   * Annuler = repartir de la derniere copie encore valable (ou d'une feuille vierge) et repeindre les operations qui restent,
   * dans l'ordre (un remplissage depend de ce qui precede). Le trait en cours est ferme : un morceau de plus ouvre un autre trait.
   */
  private reconstruire(): void {
    const restantes = this.pile.length
    const reprise = Math.min(this.reprises.length, Math.floor(restantes / PAS))
    this.reprises.length = reprise
    const copie = this.reprises[reprise - 1]
    if (copie === undefined) this.grille.fill(COULEUR_FOND)
    else this.grille.set(copie)
    for (let k = reprise * PAS; k < restantes; k++) peindre(this.grille, this.pile[k] as Operation)
    const dernier = this.pile.at(-1)
    if (dernier?.type === 'trait') dernier.ouvert = false
  }
}

/** La grille obtenue en rejouant `actions` depuis une feuille vierge. */
export function rejouer(actions: Iterable<unknown>): Grille {
  const dessin = new Dessin()
  for (const action of actions) dessin.appliquer(action)
  return dessin.grille
}
