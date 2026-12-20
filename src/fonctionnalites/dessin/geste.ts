import {
  HAUTEUR,
  LARGEUR,
  type Action,
  type ActionForme,
  type ActionTrait,
  type Point,
} from './types'

// Un GESTE : ce que fait un doigt ou une souris du debut a la fin, ramene a des actions du dessin. Logique pure : le
// composant lui donne des cases (voir `versCase`), il rend les actions a envoyer et l'apercu a montrer en attendant.

export type OutilDessin = 'crayon' | 'carre' | 'rond' | 'triangle' | 'pot'

export interface Reglage {
  readonly outil: OutilDessin
  readonly couleur: number
  /** Indice d'epaisseur, 0 a 3. */
  readonly epaisseur: number
  /** Formes : pleine (sinon contour). Sans effet pour le crayon et le pot. */
  readonly plein: boolean
}

/**
 * La case sous un point de l'ecran, rognee a la grille. `zone` est le rectangle affiche de la grille (`getBoundingClientRect`).
 * Un rectangle sans surface (pas encore affiche) rend la case (0, 0).
 */
export function versCase(
  x: number,
  y: number,
  zone: { left: number; top: number; width: number; height: number },
): Point {
  if (zone.width <= 0 || zone.height <= 0) return [0, 0]
  const colonne = Math.floor(((x - zone.left) * LARGEUR) / zone.width)
  const ligne = Math.floor(((y - zone.top) * HAUTEUR) / zone.height)
  return [Math.min(Math.max(colonne, 0), LARGEUR - 1), Math.min(Math.max(ligne, 0), HAUTEUR - 1)]
}

const memeCase = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]

export class Geste {
  private readonly points: Point[]
  private envoyes = 0
  private fini = false

  constructor(
    private readonly reglage: Reglage,
    /** Identifiant du trait (le meme pour tous ses morceaux). */
    private readonly id: number | string,
    depart: Point,
  ) {
    this.points = [depart]
  }

  get outil(): OutilDessin {
    return this.reglage.outil
  }

  /** Vrai quand le crayon a des points que `morceau` n'a pas encore rendus. */
  get enAttente(): boolean {
    return this.reglage.outil === 'crayon' && this.points.length > this.envoyes
  }

  /** Le doigt ou la souris est maintenant sur cette case. */
  deplacer(point: Point): void {
    const dernier = this.points[this.points.length - 1] as Point
    if (this.reglage.outil === 'crayon') {
      if (!memeCase(dernier, point)) this.points.push(point)
    } else if (this.reglage.outil !== 'pot') {
      // Une forme ne garde que son point d'arrivee : seul le dernier compte.
      this.points[1] = point
    } else {
      this.points[0] = point
    }
  }

  /**
   * Le crayon : les points ajoutes depuis le dernier morceau, ou `null` s'il n'y en a pas. Avec `fin`, toujours un morceau
   * (le dernier point est repete s'il n'y a rien de neuf) : le trait doit etre ferme.
   */
  morceau(fin = false): ActionTrait | null {
    if (this.reglage.outil !== 'crayon' || this.fini) return null
    let neufs = this.points.slice(this.envoyes)
    if (neufs.length === 0) {
      if (!fin) return null
      neufs = [this.points[this.points.length - 1] as Point]
    }
    this.envoyes = this.points.length
    if (fin) this.fini = true
    return {
      op: 'trait',
      id: this.id,
      couleur: this.reglage.couleur,
      epaisseur: this.reglage.epaisseur,
      points: neufs,
      fin,
    }
  }

  /** Le geste va jusqu'au bout : l'action finale (dernier morceau du trait, forme, remplissage), ou `null` si rien a dessiner. */
  terminer(point: Point): Action | null {
    this.deplacer(point)
    const { outil, couleur, epaisseur, plein } = this.reglage
    if (outil === 'crayon') return this.morceau(true)
    if (outil === 'pot') {
      const [x, y] = this.points[0] as Point
      return { op: 'remplir', x, y, couleur }
    }
    return this.forme(outil, couleur, epaisseur, plein)
  }

  /**
   * Le geste est interrompu (le systeme a repris la main sur le doigt) : un trait deja commence est ferme, tout le reste
   * est abandonne sans rien envoyer.
   */
  abandonner(): ActionTrait | null {
    return this.envoyes > 0 ? this.morceau(true) : null
  }

  /** Ce qu'il faut montrer en attendant la fin : le trait pas encore envoye, ou la forme qu'on tire. */
  apercu(): Action | null {
    const { outil, couleur, epaisseur, plein } = this.reglage
    if (outil === 'pot') return null
    if (outil !== 'crayon') return this.forme(outil, couleur, epaisseur, plein)
    // Le dernier point deja envoye relie le trait a ce qui est affiche.
    const depuis = Math.max(this.envoyes - 1, 0)
    return {
      op: 'trait',
      id: this.id,
      couleur,
      epaisseur,
      points: this.points.slice(depuis),
      fin: false,
    }
  }

  private forme(
    outil: Exclude<OutilDessin, 'crayon' | 'pot'>,
    couleur: number,
    epaisseur: number,
    plein: boolean,
  ): ActionForme | null {
    const [x0, y0] = this.points[0] as Point
    const arrivee = this.points[1]
    // Un simple toucher, sans glisser, ne dessine rien.
    if (arrivee === undefined || memeCase(this.points[0] as Point, arrivee)) return null
    return {
      op: 'forme',
      forme: outil,
      x0,
      y0,
      x1: arrivee[0],
      y1: arrivee[1],
      couleur,
      epaisseur,
      plein,
    }
  }
}
