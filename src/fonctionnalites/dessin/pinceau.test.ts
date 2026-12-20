import { describe, expect, it } from 'vitest'

import { aleatoire, casesColorees, enTexte, grilleVierge } from '../../../tests/dessin'
import { estamper, intervalleDisque, racineEntiere, tracerSegment, tracerTrait } from './pinceau'
import { HAUTEUR, LARGEUR } from './types'

describe('racineEntiere', () => {
  it('rend le plus grand entier dont le carre ne depasse pas', () => {
    expect([0, 1, 2, 3, 4, 8, 9, 15, 16, 17, 76799, 76800].map(racineEntiere)).toEqual([
      0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 277, 277,
    ])
  })
})

describe('intervalleDisque', () => {
  it('donne les colonnes de chaque ligne d’un disque de 5 cases', () => {
    expect([0, 1, 2, 3, 4].map((j) => intervalleDisque(5, j, 5))).toEqual([
      { debut: 1, fin: 3 },
      { debut: 0, fin: 4 },
      { debut: 0, fin: 4 },
      { debut: 0, fin: 4 },
      { debut: 1, fin: 3 },
    ])
  })

  it('rend un intervalle vide quand la ligne ne touche pas le disque', () => {
    const { debut, fin } = intervalleDisque(8, 0, 2)
    expect(debut).toBeGreaterThan(fin)
  })
})

describe('estamper', () => {
  it('pose un carre de 2 cases dont la case visee est celle du bas et de la droite', () => {
    const grille = grilleVierge()
    estamper(grille, 10, 10, 0, 3)
    expect(enTexte(grille, 8, 8, 4, 4)).toEqual(['....', '.33.', '.33.', '....'])
  })

  it('pose un disque de 4 cases sans ses coins', () => {
    const grille = grilleVierge()
    estamper(grille, 10, 10, 1, 4)
    expect(enTexte(grille, 7, 7, 6, 6)).toEqual([
      '......',
      '..44..',
      '.4444.',
      '.4444.',
      '..44..',
      '......',
    ])
  })

  it('pose les quatre epaisseurs : 2, 4, 8 et 16 cases de large', () => {
    const largeurs = [0, 1, 2, 3].map((epaisseur) => {
      const grille = grilleVierge()
      estamper(grille, 100, 100, epaisseur, 1)
      // La ligne du milieu est la plus large.
      const milieu = Array.from(grille.subarray(100 * LARGEUR, 101 * LARGEUR))
      return milieu.filter((c) => c === 1).length
    })
    expect(largeurs).toEqual([2, 4, 8, 16])
  })

  it('rogne a la grille aux quatre coins sans rien ecrire ailleurs', () => {
    const haut = grilleVierge()
    estamper(haut, 0, 0, 1, 4)
    expect(enTexte(haut, 0, 0, 3, 3)).toEqual(['44.', '4..', '...'])
    expect(casesColorees(haut)).toBe(3)

    const bas = grilleVierge()
    estamper(bas, LARGEUR - 1, HAUTEUR - 1, 1, 4)
    expect(enTexte(bas, LARGEUR - 4, HAUTEUR - 3, 4, 3)).toEqual(['..44', '.444', '.444'])
    expect(casesColorees(bas)).toBe(8)
  })

  it('ne pose rien quand le pinceau est entierement hors de la grille', () => {
    const grille = grilleVierge()
    estamper(grille, -50, 10, 3, 4)
    estamper(grille, 10, HAUTEUR + 50, 3, 4)
    expect(casesColorees(grille)).toBe(0)
  })
})

describe('tracerSegment', () => {
  it('trace une horizontale, bouts inclus', () => {
    const grille = grilleVierge()
    tracerSegment(grille, 5, 5, 9, 5, 0, 2)
    expect(enTexte(grille, 3, 3, 8, 4)).toEqual(['........', '.222222.', '.222222.', '........'])
  })

  it('trace une diagonale en escalier', () => {
    const grille = grilleVierge()
    tracerSegment(grille, 0, 0, 3, 3, 0, 5)
    expect(enTexte(grille, 0, 0, 4, 4)).toEqual(['55..', '555.', '.555', '..55'])
  })

  it('donne les memes cases dans les deux sens pour une diagonale ou une droite', () => {
    const aller = grilleVierge()
    const retour = grilleVierge()
    tracerSegment(aller, 40, 30, 90, 80, 2, 1)
    tracerSegment(retour, 90, 80, 40, 30, 2, 1)
    expect(retour).toEqual(aller)
  })

  it('relie un point a lui-meme : un seul tampon', () => {
    const grille = grilleVierge()
    tracerSegment(grille, 20, 20, 20, 20, 1, 6)
    expect(casesColorees(grille)).toBe(12)
  })

  it('suit une pente douce sans trou : une case par colonne', () => {
    const grille = grilleVierge()
    tracerSegment(grille, 0, 100, 60, 105, 0, 1)
    for (let x = 1; x <= 60; x++) {
      const colonne = Array.from({ length: HAUTEUR }, (_, y) => grille[y * LARGEUR + x])
      expect(colonne.some((c) => c === 1)).toBe(true)
    }
  })

  it('ne ralentit pas sur un segment qui sort de la grille : les cases hors grille sont rognees', () => {
    const grille = grilleVierge()
    tracerSegment(grille, 10, 10, 10, 10, 0, 1)
    tracerSegment(grille, 0, 0, LARGEUR - 1, HAUTEUR - 1, 3, 2)
    expect(grille[(HAUTEUR - 1) * LARGEUR + LARGEUR - 1]).toBe(2)
  })
})

describe('tracerSegment : union des pinceaux', () => {
  /** La definition, mot pour mot : le pinceau pose sur chaque case de Bresenham (lente, ecrit tout). */
  function naif(
    grille: Uint8Array,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    e: number,
    c: number,
  ) {
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let erreur = dx + dy
    let [x, y] = [x0, y0]
    for (;;) {
      estamper(grille, x, y, e, c)
      if (x === x1 && y === y1) return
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
  }

  const identiques = (a: Uint8Array, b: Uint8Array) => a.every((valeur, k) => valeur === b[k])

  it('donne exactement les memes cases que la pose du pinceau sur chaque case, pour 1 000 segments au hasard', () => {
    const hasard = aleatoire(99)
    const attendu = grilleVierge()
    const obtenu = grilleVierge()
    for (let essai = 0; essai < 1000; essai++) {
      attendu.fill(0)
      obtenu.fill(0)
      const proche = essai % 2 === 0
      const x0 = hasard(LARGEUR)
      const y0 = hasard(HAUTEUR)
      const x1 = proche ? Math.max(0, Math.min(LARGEUR - 1, x0 + hasard(41) - 20)) : hasard(LARGEUR)
      const y1 = proche ? Math.max(0, Math.min(HAUTEUR - 1, y0 + hasard(41) - 20)) : hasard(HAUTEUR)
      const epaisseur = hasard(4)
      naif(attendu, x0, y0, x1, y1, epaisseur, 7)
      tracerSegment(obtenu, x0, y0, x1, y1, epaisseur, 7)
      expect(
        identiques(obtenu, attendu),
        `(${x0}, ${y0}) → (${x1}, ${y1}) epaisseur ${epaisseur}`,
      ).toBe(true)
    }
  })

  it('rogne les segments qui touchent les bords, dans toutes les directions', () => {
    const hasard = aleatoire(5)
    const bord = (limite: number) => [0, 1, limite - 2, limite - 1][hasard(4)] as number
    const attendu = grilleVierge()
    const obtenu = grilleVierge()
    for (let essai = 0; essai < 400; essai++) {
      attendu.fill(0)
      obtenu.fill(0)
      const [x0, y0, x1, y1] = [
        bord(LARGEUR),
        bord(HAUTEUR),
        hasard(LARGEUR),
        bord(HAUTEUR),
      ] as const
      const epaisseur = hasard(4)
      naif(attendu, x0, y0, x1, y1, epaisseur, 3)
      tracerSegment(obtenu, x0, y0, x1, y1, epaisseur, 3)
      expect(identiques(obtenu, attendu)).toBe(true)
    }
  })

  it('une epaisseur inconnue ne dessine rien', () => {
    const grille = grilleVierge()
    tracerSegment(grille, 1, 1, 50, 50, 9, 1)
    expect(casesColorees(grille)).toBe(0)
  })
})

describe('tracerTrait', () => {
  it('un trait d’un seul point est un tampon', () => {
    const grille = grilleVierge()
    tracerTrait(grille, [10, 10], 0, 0, 3)
    expect(enTexte(grille, 8, 8, 4, 4)).toEqual(['....', '.33.', '.33.', '....'])
  })

  it('peindre le trait entier ou en deux fois donne la meme grille', () => {
    const entier = grilleVierge()
    tracerTrait(entier, [10, 10, 40, 20, 60, 90, 20, 100], 0, 2, 7)
    const morceaux = grilleVierge()
    tracerTrait(morceaux, [10, 10, 40, 20], 0, 2, 7)
    tracerTrait(morceaux, [10, 10, 40, 20, 60, 90, 20, 100], 2, 2, 7)
    expect(morceaux).toEqual(entier)
  })

  it('un premier morceau d’un point puis la suite : le tampon du premier point reste', () => {
    const grille = grilleVierge()
    tracerTrait(grille, [10, 10], 0, 0, 3)
    tracerTrait(grille, [10, 10, 14, 10], 1, 0, 3)
    expect(enTexte(grille, 8, 8, 8, 4)).toEqual(['........', '.333333.', '.333333.', '........'])
  })
})
