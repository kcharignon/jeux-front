import { describe, expect, it } from 'vitest'

import { Geste, POINTS_PAR_TRAIT, versCase, type Reglage } from './geste'
import type { Point } from './types'

const crayon: Reglage = { outil: 'crayon', couleur: 4, epaisseur: 1, plein: true }
const reglage = (outil: Reglage['outil'], plein = true): Reglage => ({
  outil,
  couleur: 11,
  epaisseur: 2,
  plein,
})
/** Des identifiants 7, 8, 9… : le premier sert au premier trait, les suivants aux traits que le plafond ouvre. */
const ids = () => {
  let suivant = 7
  return () => suivant++
}

describe('versCase', () => {
  const zone = { left: 10, top: 20, width: 640, height: 480 }

  it('convertit un point de l’ecran en case de la grille (la grille est affichee a l’echelle)', () => {
    expect(versCase(10, 20, zone)).toEqual([0, 0])
    expect(versCase(10 + 320, 20 + 240, zone)).toEqual([160, 120])
    expect(versCase(10 + 639, 20 + 479, zone)).toEqual([319, 239])
  })

  it('rogne a la grille quand le doigt sort de la zone', () => {
    expect(versCase(-500, -500, zone)).toEqual([0, 0])
    expect(versCase(5000, 5000, zone)).toEqual([319, 239])
  })

  it('rend la case (0, 0) quand la zone n’a pas de surface', () => {
    expect(versCase(30, 30, { left: 0, top: 0, width: 0, height: 0 })).toEqual([0, 0])
  })
})

describe('Geste : crayon', () => {
  it('envoie les points par morceaux, sans jamais repeter ni sauter un point, et ferme le trait', () => {
    const geste = new Geste(crayon, [10, 10], ids())
    expect(geste.enAttente).toBe(true)
    expect(geste.deplacer([12, 10])).toBeNull()
    expect(geste.deplacer([12, 10])).toBeNull()
    expect(geste.morceau()).toEqual({
      op: 'trait',
      id: 7,
      couleur: 4,
      epaisseur: 1,
      points: [
        [10, 10],
        [12, 10],
      ],
      fin: false,
    })
    expect(geste.enAttente).toBe(false)
    expect(geste.morceau()).toBeNull()
    geste.deplacer([20, 30])
    expect(geste.terminer([21, 31])).toEqual([
      {
        op: 'trait',
        id: 7,
        couleur: 4,
        epaisseur: 1,
        points: [
          [20, 30],
          [21, 31],
        ],
        fin: true,
      },
    ])
    expect(geste.morceau(true)).toBeNull()
  })

  it('un simple toucher est un trait d’un point, ferme', () => {
    const geste = new Geste(crayon, [5, 6], ids())
    expect(geste.terminer([5, 6])).toMatchObject([{ points: [[5, 6]], fin: true }])
  })

  it('ferme le trait en repetant le dernier point quand tout a deja ete envoye', () => {
    const geste = new Geste(crayon, [5, 6], ids())
    geste.deplacer([8, 9])
    geste.morceau()
    expect(geste.terminer([8, 9])).toMatchObject([{ points: [[8, 9]], fin: true }])
  })

  it('l’apercu montre ce qui n’est pas encore envoye, relie au dernier point envoye', () => {
    const geste = new Geste(crayon, [5, 6], ids())
    geste.deplacer([8, 9])
    expect(geste.apercu()).toMatchObject({
      points: [
        [5, 6],
        [8, 9],
      ],
    })
    geste.morceau()
    geste.deplacer([20, 20])
    expect(geste.apercu()).toMatchObject({
      points: [
        [8, 9],
        [20, 20],
      ],
      fin: false,
    })
  })

  it('abandonner ferme un trait deja commence, et ne dit rien sinon', () => {
    const neuf = new Geste(crayon, [5, 6], ids())
    neuf.deplacer([8, 9])
    expect(neuf.abandonner()).toBeNull()

    const commence = new Geste(crayon, [5, 6], ids())
    commence.morceau()
    expect(commence.abandonner()).toMatchObject({ id: 7, points: [[5, 6]], fin: true })
  })

  describe('plafond de points par trait', () => {
    const parcours = (n: number): Point[] => Array.from({ length: n }, (_, i) => [i % 320, 100])

    it('ferme le trait au plafond, tout de suite, et repart du meme point avec un autre identifiant', () => {
      const geste = new Geste(crayon, [0, 100], ids())
      const fermetures = []
      for (const point of parcours(POINTS_PAR_TRAIT + 1).slice(1)) {
        const fermeture = geste.deplacer(point)
        if (fermeture !== null) fermetures.push(fermeture)
      }
      expect(fermetures).toHaveLength(1)
      const [fermeture] = fermetures
      expect(fermeture).toMatchObject({ id: 7, fin: true })
      expect(fermeture?.points).toHaveLength(POINTS_PAR_TRAIT)
      expect(fermeture?.points.at(-1)).toEqual([(POINTS_PAR_TRAIT - 1) % 320, 100])

      // Le trait suivant (id 8) commence au point ou l'autre s'est arrete, puis continue.
      expect(geste.morceau()).toMatchObject({
        id: 8,
        fin: false,
        points: [
          [(POINTS_PAR_TRAIT - 1) % 320, 100],
          [POINTS_PAR_TRAIT % 320, 100],
        ],
      })
    })

    it('si le plafond tombe sur le dernier point, rend la fermeture puis le trait d’un point qui la suit', () => {
      const geste = new Geste(crayon, [0, 100], ids())
      for (const point of parcours(POINTS_PAR_TRAIT - 1).slice(1)) geste.deplacer(point)
      const actions = geste.terminer([POINTS_PAR_TRAIT - 1, 100])
      expect(actions).toHaveLength(2)
      expect(actions[0]).toMatchObject({ id: 7, fin: true })
      expect(actions[1]).toMatchObject({ id: 8, fin: true, points: [[POINTS_PAR_TRAIT - 1, 100]] })
    })

    it('abandonner juste apres un plafond ne renvoie rien (l’ancien trait est deja ferme)', () => {
      const geste = new Geste(crayon, [0, 100], ids())
      for (const point of parcours(POINTS_PAR_TRAIT).slice(1)) geste.deplacer(point)
      expect(geste.abandonner()).toBeNull()
    })
  })
})

describe('Geste : formes', () => {
  it.each(['carre', 'rond', 'triangle'] as const)(
    '%s : une seule action, a la fin du glissement',
    (outil) => {
      const geste = new Geste(reglage(outil, false), [10, 20], ids())
      expect(geste.deplacer([30, 25])).toBeNull()
      geste.deplacer([40, 50])
      expect(geste.morceau()).toBeNull()
      expect(geste.enAttente).toBe(false)
      expect(geste.apercu()).toMatchObject({ op: 'forme', forme: outil, x1: 40, y1: 50 })
      expect(geste.terminer([45, 60])).toEqual([
        {
          op: 'forme',
          forme: outil,
          x0: 10,
          y0: 20,
          x1: 45,
          y1: 60,
          couleur: 11,
          epaisseur: 2,
          plein: false,
        },
      ])
      expect(geste.abandonner()).toBeNull()
    },
  )

  it('un simple toucher, sans glisser, ne dessine rien', () => {
    const geste = new Geste(reglage('rond'), [10, 20], ids())
    expect(geste.apercu()).toBeNull()
    expect(geste.terminer([10, 20])).toEqual([])
  })

  it('ne consomme pas d’identifiant de trait', () => {
    const nouvelId = ids()
    new Geste(reglage('carre'), [10, 20], nouvelId)
    expect(nouvelId()).toBe(7)
  })
})

describe('Geste : pot de peinture', () => {
  it('remplit la case ou le doigt se leve, sans apercu', () => {
    const geste = new Geste(reglage('pot'), [10, 20], ids())
    expect(geste.deplacer([12, 22])).toBeNull()
    expect(geste.apercu()).toBeNull()
    expect(geste.morceau()).toBeNull()
    expect(geste.terminer([14, 24])).toEqual([{ op: 'remplir', x: 14, y: 24, couleur: 11 }])
    expect(geste.outil).toBe('pot')
  })
})
