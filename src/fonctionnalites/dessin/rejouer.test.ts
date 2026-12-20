import { describe, expect, it } from 'vitest'

import {
  aleatoire,
  annuler,
  casesColorees,
  enTexte,
  forme,
  grilleVierge,
  remplir,
  trait,
} from '../../../tests/dessin'
import { Dessin, rejouer } from './rejouer'
import { HAUTEUR, LARGEUR, type Action, type Point } from './types'

describe('Dessin.appliquer', () => {
  it('ignore une action illegale, la dit et ne change rien', () => {
    const dessin = new Dessin()
    expect(dessin.appliquer(remplir(500, 5, 1))).toBe(false)
    expect(dessin.appliquer({ op: 'dessiner' })).toBe(false)
    expect(dessin.appliquer(null)).toBe(false)
    expect(casesColorees(dessin.grille)).toBe(0)
    expect(dessin.annulables).toBe(0)
  })

  it('un trait d’un point est un tampon, un trait de deux points une ligne', () => {
    const dessin = new Dessin()
    expect(dessin.appliquer(trait([[10, 10]], { couleur: 3 }))).toBe(true)
    expect(enTexte(dessin.grille, 8, 8, 4, 4)).toEqual(['....', '.33.', '.33.', '....'])
    dessin.appliquer(
      trait(
        [
          [20, 20],
          [24, 20],
        ],
        { id: 2, couleur: 4 },
      ),
    )
    expect(enTexte(dessin.grille, 18, 18, 8, 4)).toEqual([
      '........',
      '.444444.',
      '.444444.',
      '........',
    ])
    expect(dessin.annulables).toBe(2)
  })

  it('un trait envoye par morceaux donne la meme grille que d’un seul tenant, quel que soit le decoupage', () => {
    const hasard = aleatoire(7)
    for (let essai = 0; essai < 30; essai++) {
      const points = Array.from(
        { length: 2 + hasard(30) },
        () => [hasard(LARGEUR), hasard(HAUTEUR)] as const,
      )
      const options = { id: essai, couleur: 1 + hasard(15), epaisseur: hasard(4) }
      const entier = rejouer([trait(points, options)])
      const morceaux: Action[] = []
      for (let debut = 0; debut < points.length;) {
        const taille = 1 + hasard(5)
        const fin = Math.min(debut + taille, points.length)
        morceaux.push(trait(points.slice(debut, fin), { ...options, fin: fin === points.length }))
        debut = fin
      }
      expect(rejouer(morceaux)).toEqual(entier)
    }
  })

  it('les morceaux d’un trait ne comptent que pour un dessin a annuler', () => {
    const dessin = new Dessin()
    dessin.appliquer(trait([[10, 10]], { id: 'a', fin: false, epaisseur: 1 }))
    dessin.appliquer(trait([[30, 10]], { id: 'a', fin: false, epaisseur: 1 }))
    dessin.appliquer(trait([[30, 40]], { id: 'a', fin: true, epaisseur: 1 }))
    expect(dessin.annulables).toBe(1)
    dessin.appliquer(annuler)
    expect(casesColorees(dessin.grille)).toBe(0)
  })

  it('le premier morceau fixe la couleur et l’epaisseur du trait', () => {
    const dessin = new Dessin()
    dessin.appliquer(trait([[10, 10]], { id: 1, fin: false, couleur: 3, epaisseur: 0 }))
    dessin.appliquer(trait([[14, 10]], { id: 1, couleur: 9, epaisseur: 3 }))
    expect(new Set(dessin.grille)).toEqual(new Set([0, 3]))
    expect(casesColorees(dessin.grille)).toBe(12)
  })

  it('un morceau d’un autre id, ou apres la fin, ouvre un nouveau trait', () => {
    const dessin = new Dessin()
    dessin.appliquer(trait([[10, 10]], { id: 1, fin: false }))
    dessin.appliquer(trait([[50, 50]], { id: 2, fin: true }))
    dessin.appliquer(trait([[90, 90]], { id: 2, fin: true }))
    expect(dessin.annulables).toBe(3)
    // Pas de segment entre des traits distincts : (10, 10) et (50, 50) ne sont pas relies.
    expect(dessin.grille[30 * LARGEUR + 30]).toBe(0)
  })

  it('un morceau qui suit une annulation du trait ouvert commence un nouveau trait', () => {
    const dessin = new Dessin()
    dessin.appliquer(trait([[10, 10]], { id: 1, fin: false }))
    dessin.appliquer(annuler)
    dessin.appliquer(trait([[60, 60]], { id: 1, fin: true }))
    expect(dessin.annulables).toBe(1)
    expect(dessin.grille[10 * LARGEUR + 10]).toBe(0)
    expect(dessin.grille[60 * LARGEUR + 60]).toBe(1)
  })
})

describe('annuler', () => {
  it('sans dessin : legal et sans effet', () => {
    const dessin = new Dessin()
    expect(dessin.appliquer(annuler)).toBe(true)
    expect(dessin.annulables).toBe(0)
  })

  it('retire le dernier dessin, jusqu’a la feuille vierge', () => {
    const dessin = new Dessin()
    dessin.appliquer(forme('carre', [10, 10], [20, 20]))
    dessin.appliquer(forme('rond', [30, 30], [50, 50], { couleur: 4 }))
    dessin.appliquer(
      trait(
        [
          [100, 100],
          [150, 120],
        ],
        { couleur: 5 },
      ),
    )
    const apresDeux = rejouer([
      forme('carre', [10, 10], [20, 20]),
      forme('rond', [30, 30], [50, 50], { couleur: 4 }),
    ])

    dessin.appliquer(annuler)
    expect(dessin.grille).toEqual(apresDeux)
    dessin.appliquer(annuler)
    dessin.appliquer(annuler)
    expect(casesColorees(dessin.grille)).toBe(0)
    expect(dessin.annulables).toBe(0)
    dessin.appliquer(annuler)
    expect(casesColorees(dessin.grille)).toBe(0)
  })

  it('annuler un remplissage restitue le dessin d’avant', () => {
    const dessin = new Dessin()
    dessin.appliquer(forme('carre', [10, 10], [40, 40], { plein: false }))
    const avant = dessin.grille.slice()
    dessin.appliquer(remplir(20, 20, 4))
    expect(dessin.grille).not.toEqual(avant)
    dessin.appliquer(annuler)
    expect(dessin.grille).toEqual(avant)
  })

  it('annuler le dessin sous un remplissage refait le remplissage sur ce qui reste', () => {
    // Le remplissage a ete fait dans le carre ferme ; sans le carre, il aurait rempli toute la feuille.
    const dessin = new Dessin()
    dessin.appliquer(forme('carre', [10, 10], [40, 40], { plein: false }))
    dessin.appliquer(remplir(20, 20, 4))
    dessin.appliquer(forme('rond', [100, 100], [120, 120]))
    dessin.appliquer(annuler)
    expect(dessin.grille).toEqual(
      rejouer([forme('carre', [10, 10], [40, 40], { plein: false }), remplir(20, 20, 4)]),
    )
    expect(dessin.grille[0]).toBe(0)
  })

  it('une annulation aleatoire vaut la liste sans le dessin retire', () => {
    const hasard = aleatoire(11)
    const actions: Action[] = []
    for (let k = 0; k < 40; k++) {
      const x = hasard(LARGEUR)
      const y = hasard(HAUTEUR)
      const choix = hasard(3)
      if (choix === 0)
        actions.push(
          trait(
            [
              [x, y],
              [hasard(LARGEUR), hasard(HAUTEUR)],
            ],
            { id: k, couleur: 1 + hasard(15), epaisseur: hasard(4) },
          ),
        )
      else if (choix === 1)
        actions.push(
          forme(
            ['carre', 'rond', 'triangle'][hasard(3)] as 'carre',
            [x, y],
            [hasard(LARGEUR), hasard(HAUTEUR)],
            { couleur: 1 + hasard(15), plein: hasard(2) === 0 },
          ),
        )
      else actions.push(remplir(x, y, hasard(16)))
    }
    const dessin = new Dessin()
    for (const action of actions) dessin.appliquer(action)
    dessin.appliquer(annuler)
    expect(dessin.grille).toEqual(rejouer(actions.slice(0, -1)))
  })
})

describe('rejouer', () => {
  it('rend la feuille vierge pour une liste vide', () => {
    expect(rejouer([])).toEqual(grilleVierge())
  })

  it('est deterministe : deux rejeux de la meme liste donnent la meme grille', () => {
    const actions = [
      forme('triangle', [5, 5], [200, 120], { plein: false, epaisseur: 2 }),
      remplir(10, 10, 6),
    ]
    expect(rejouer(actions)).toEqual(rejouer(actions))
  })

  it('ignore les actions illegales au milieu de la liste', () => {
    const bonnes = [forme('carre', [10, 10], [20, 20]), remplir(0, 0, 2)]
    const melangees = [
      bonnes[0],
      { op: 'forme', forme: 'etoile' },
      remplir(-1, 0, 2),
      bonnes[1],
      trait([[1.5, 2]]),
    ]
    expect(rejouer(melangees)).toEqual(rejouer(bonnes))
  })
})

describe('annuler loin dans l’historique (copies de reprise)', () => {
  /** Une action tiree au hasard, d'un seul morceau (un trait d'un seul coup). */
  function unDessin(hasard: (borne: number) => number, k: number): Action {
    const choix = hasard(3)
    const [x, y] = [hasard(LARGEUR), hasard(HAUTEUR)]
    if (choix === 0)
      return trait(
        [
          [x, y],
          [hasard(LARGEUR), hasard(HAUTEUR)],
        ],
        { id: k, couleur: 1 + hasard(15), epaisseur: hasard(4) },
      )
    if (choix === 1)
      return forme(
        ['carre', 'rond', 'triangle'][hasard(3)] as 'carre',
        [x, y],
        [hasard(LARGEUR), hasard(HAUTEUR)],
        { couleur: 1 + hasard(15), plein: hasard(2) === 0 },
      )
    return remplir(x, y, hasard(16))
  }

  it('chaque annulation donne la grille du rejeu sans les dessins retires, d’un bout a l’autre de l’historique', () => {
    const hasard = aleatoire(31)
    const historique = Array.from({ length: 40 }, (_, k) => unDessin(hasard, k))
    const dessin = new Dessin()
    for (const action of historique) dessin.appliquer(action)
    for (let reste = historique.length - 1; reste >= 0; reste--) {
      dessin.appliquer(annuler)
      expect(dessin.annulables).toBe(reste)
      expect(dessin.grille, `apres ${reste} dessins`).toEqual(rejouer(historique.slice(0, reste)))
    }
  })

  it('dessiner apres avoir annule, puis annuler encore : les copies gardees ne servent que tant qu’elles sont valables', () => {
    const hasard = aleatoire(77)
    const dessin = new Dessin()
    let historique: Action[] = []
    const ajouter = (nombre: number) => {
      for (let k = 0; k < nombre; k++) {
        const action = unDessin(hasard, historique.length + 1000 * hasard(1000))
        historique = [...historique, action]
        dessin.appliquer(action)
      }
    }
    const retirer = (nombre: number) => {
      for (let k = 0; k < nombre; k++) {
        historique = historique.slice(0, -1)
        dessin.appliquer(annuler)
      }
    }
    ajouter(40)
    retirer(25)
    ajouter(30)
    expect(dessin.grille).toEqual(rejouer(historique))
    retirer(12)
    expect(dessin.grille).toEqual(rejouer(historique))
    ajouter(20)
    retirer(45)
    expect(historique.length).toBeGreaterThan(0)
    expect(dessin.grille).toEqual(rejouer(historique))
    expect(dessin.annulables).toBe(historique.length)
  })

  it('annuler ferme le trait en cours : un morceau de plus ouvre un autre trait', () => {
    const dessin = new Dessin()
    dessin.appliquer(trait([[10, 10]], { id: 1, fin: false }))
    dessin.appliquer(forme('carre', [100, 100], [120, 120]))
    dessin.appliquer(annuler)
    dessin.appliquer(trait([[200, 10]], { id: 1, fin: true }))
    expect(dessin.annulables).toBe(2)
    // Pas de segment entre (10, 10) et (200, 10).
    expect(dessin.grille[10 * LARGEUR + 100]).toBe(0)
  })
})

describe('vitesse', () => {
  /** 400 actions comme celles d'un vrai dessin : surtout des traits, des formes, quelques pots de peinture et annulations. */
  function dessinRealiste(): Action[] {
    const hasard = aleatoire(2026)
    const actions: Action[] = []
    for (let k = 0; k < 400; k++) {
      const choix = hasard(100)
      const couleur = 1 + hasard(15)
      if (choix < 66) {
        const pas = 3 + hasard(7)
        const x = hasard(LARGEUR / 2)
        const y = 20 + hasard(HAUTEUR - 40)
        const points = Array.from({ length: 8 + hasard(33) }, (_, i): Point => [
          Math.min(LARGEUR - 1, x + i * pas),
          Math.max(0, Math.min(HAUTEUR - 1, y + hasard(17) - 8)),
        ])
        actions.push(trait(points, { id: k, couleur, epaisseur: hasard(4) }))
      } else if (choix < 90) {
        actions.push(
          forme(
            ['carre', 'rond', 'triangle'][hasard(3)] as 'carre',
            [hasard(LARGEUR), hasard(HAUTEUR)],
            [hasard(LARGEUR), hasard(HAUTEUR)],
            { couleur, epaisseur: hasard(4), plein: hasard(2) === 0 },
          ),
        )
      } else if (choix < 95) {
        actions.push(remplir(hasard(LARGEUR), hasard(HAUTEUR), couleur))
      } else {
        actions.push(annuler)
      }
    }
    return actions
  }

  // Garde-fou LARGE : la couverture de code et les autres fichiers de tests qui tournent en meme temps (et une machine
  // partagee) multiplient la duree par 3 a 5, un seuil de 100 ms serait un test capricieux. Le critere du ticket (400 actions
  // en moins de 100 ms) se verifie sans couverture, dans les trois navigateurs, par e2e/dessin.spec.ts.
  it('rejoue 400 actions sans ralentissement (bien moins de 500 ms, meme avec la couverture)', () => {
    const actions = dessinRealiste()
    rejouer(actions)
    const durees = Array.from({ length: 5 }, () => {
      const debut = performance.now()
      rejouer(actions)
      return performance.now() - debut
    })
    expect(Math.min(...durees)).toBeLessThan(500)
  })
})
