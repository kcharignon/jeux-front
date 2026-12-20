import { describe, expect, it } from 'vitest'

import { casesColorees, enTexte, forme, grilleVierge } from '../../../tests/dessin'
import { peindreForme } from './formes'
import { HAUTEUR, LARGEUR } from './types'

function peinte(action: ReturnType<typeof forme>) {
  const grille = grilleVierge()
  peindreForme(grille, action)
  return grille
}

describe('carre', () => {
  it('plein : la case englobante, bouts inclus (c + 1 cases de cote)', () => {
    const grille = peinte(forme('carre', [4, 4], [6, 6], { couleur: 3 }))
    expect(enTexte(grille, 3, 3, 5, 5)).toEqual(['.....', '.333.', '.333.', '.333.', '.....'])
  })

  it('le cote est le plus grand des deux deplacements', () => {
    const grille = peinte(forme('carre', [10, 10], [12, 15]))
    expect(casesColorees(grille)).toBe(36)
    expect(enTexte(grille, 9, 9, 8, 8)[1]).toBe('.111111.')
    expect(enTexte(grille, 9, 9, 8, 8)[6]).toBe('.111111.')
  })

  it('contour : une bande de t cases a l’interieur (t = 2 pour l’epaisseur 0)', () => {
    const grille = peinte(forme('carre', [10, 10], [15, 15], { plein: false, couleur: 5 }))
    expect(enTexte(grille, 9, 9, 8, 8)).toEqual([
      '........',
      '.555555.',
      '.555555.',
      '.55..55.',
      '.55..55.',
      '.555555.',
      '.555555.',
      '........',
    ])
  })

  it('contour trop epais pour la forme : elle est pleine', () => {
    const contour = peinte(forme('carre', [10, 10], [13, 13], { plein: false, epaisseur: 1 }))
    const plein = peinte(forme('carre', [10, 10], [13, 13]))
    expect(contour).toEqual(plein)
  })

  it('un glissement nul donne une seule case', () => {
    expect(casesColorees(peinte(forme('carre', [50, 50], [50, 50])))).toBe(1)
  })

  it('suit le sens du glissement, vers le haut et vers la gauche', () => {
    const grille = peinte(forme('carre', [20, 20], [18, 16], { couleur: 2 }))
    // c = 4 : x de 20 a 16, y de 20 a 16.
    expect(enTexte(grille, 15, 15, 7, 7)[0]).toBe('.......')
    expect(enTexte(grille, 15, 15, 7, 7)[1]).toBe('.22222.')
    expect(enTexte(grille, 15, 15, 7, 7)[5]).toBe('.22222.')
    expect(casesColorees(grille)).toBe(25)
  })

  it('rogne ce qui sort de la grille, a droite et a gauche', () => {
    expect(casesColorees(peinte(forme('carre', [310, 100], [311, 130])))).toBe(10 * 31)
    expect(casesColorees(peinte(forme('carre', [5, 100], [4, 70])))).toBe(6 * 31)
  })

  it('rogne ce qui sort de la grille, en bas et en haut', () => {
    expect(casesColorees(peinte(forme('carre', [100, 230], [131, 231])))).toBe(32 * 10)
    expect(casesColorees(peinte(forme('carre', [100, 3], [101, 0])))).toBe(4 * 4)
  })

  it('peut couvrir toute la grille', () => {
    const grille = peinte(forme('carre', [0, 0], [LARGEUR - 1, HAUTEUR - 1]))
    expect(casesColorees(grille)).toBe(LARGEUR * HAUTEUR)
  })
})

describe('triangle rectangle isocele', () => {
  // Fenetre de 9 × 9 cases (x et y de 6 a 14) autour de l'angle droit, pose en (10, 10).
  const orientation = (x1: number, y1: number) =>
    enTexte(peinte(forme('triangle', [10, 10], [x1, y1], { couleur: 6 })), 6, 6, 9, 9)
  const VIDE = '.........'

  it('angle droit en haut a gauche quand on glisse vers le bas et la droite', () => {
    expect(orientation(13, 13)).toEqual([
      VIDE,
      VIDE,
      VIDE,
      VIDE,
      '....6666.',
      '....666..',
      '....66...',
      '....6....',
      VIDE,
    ])
  })

  it('angle droit en bas a gauche quand on glisse vers le haut et la droite', () => {
    expect(orientation(13, 7)).toEqual([
      VIDE,
      '....6....',
      '....66...',
      '....666..',
      '....6666.',
      VIDE,
      VIDE,
      VIDE,
      VIDE,
    ])
  })

  it('angle droit en haut a droite quand on glisse vers le bas et la gauche', () => {
    expect(orientation(7, 13)).toEqual([
      VIDE,
      VIDE,
      VIDE,
      VIDE,
      '.6666....',
      '..666....',
      '...66....',
      '....6....',
      VIDE,
    ])
  })

  it('angle droit en bas a droite quand on glisse vers le haut et la gauche', () => {
    expect(orientation(7, 7)).toEqual([
      VIDE,
      '....6....',
      '...66....',
      '..666....',
      '.6666....',
      VIDE,
      VIDE,
      VIDE,
      VIDE,
    ])
  })

  it('plein : (c + 1)(c + 2) / 2 cases', () => {
    expect(casesColorees(peinte(forme('triangle', [50, 50], [59, 59])))).toBe((10 * 11) / 2)
  })

  it('contour : les deux jambes et l’hypotenuse, le coeur vide', () => {
    const grille = peinte(forme('triangle', [10, 10], [25, 25], { plein: false }))
    const texte = enTexte(grille, 9, 9, 18, 18)
    expect(texte[1]).toBe('.1111111111111111.')
    expect(texte[2]).toBe(`.${'1'.repeat(15)}..`)
    // Le coeur (hors des jambes et de l’hypotenuse) est vide.
    expect(grille[14 * LARGEUR + 14]).toBe(0)
    // Les jambes et le bord de l’hypotenuse sont pleins.
    expect(grille[20 * LARGEUR + 10]).toBe(1)
    expect(grille[10 * LARGEUR + 22]).toBe(1)
    expect(grille[17 * LARGEUR + 18]).toBe(1)
  })

  it('contour d’un petit triangle : tout est plein', () => {
    const contour = peinte(forme('triangle', [10, 10], [14, 14], { plein: false, epaisseur: 1 }))
    expect(contour).toEqual(peinte(forme('triangle', [10, 10], [14, 14])))
  })

  it('contour dont la bande de l’hypotenuse touche celle des jambes : une seule bande', () => {
    const grille = peinte(forme('triangle', [10, 10], [20, 20], { plein: false }))
    // Ligne j = 4 : jambe gauche de 2 cases, trou, puis hypotenuse de 3 cases (c − j = 6, i = 4..6).
    expect(enTexte(grille, 10, 14, 11, 1)[0]).toBe('11..111....')
  })

  it('ecrit deux bandes quand un trou les separe', () => {
    const grille = peinte(forme('triangle', [10, 10], [40, 40], { plein: false }))
    const ligne = enTexte(grille, 10, 25, 31, 1)[0] as string
    expect(ligne.startsWith('11.')).toBe(true)
    expect(ligne).toContain('1'.repeat(3))
  })

  it('un glissement nul donne une seule case, et rogne hors grille', () => {
    expect(casesColorees(peinte(forme('triangle', [7, 7], [7, 7])))).toBe(1)
    expect(casesColorees(peinte(forme('triangle', [315, 100], [316, 130])))).toBeGreaterThan(0)
  })
})

describe('rond', () => {
  it('plein de 5 cases : un disque sans coins', () => {
    const grille = peinte(forme('rond', [10, 10], [14, 14], { couleur: 9 }))
    expect(enTexte(grille, 9, 9, 7, 7)).toEqual([
      '.......',
      '..999..',
      '.99999.',
      '.99999.',
      '.99999.',
      '..999..',
      '.......',
    ])
  })

  it('plein de 4 cases : le meme disque que le pinceau de 4', () => {
    const grille = peinte(forme('rond', [10, 10], [13, 13], { couleur: 4 }))
    expect(enTexte(grille, 9, 9, 6, 6)).toEqual([
      '......',
      '..44..',
      '.4444.',
      '.4444.',
      '..44..',
      '......',
    ])
  })

  it('le plus petit rond tient en une case', () => {
    expect(casesColorees(peinte(forme('rond', [30, 30], [30, 30])))).toBe(1)
  })

  it('contour : un anneau de 2 cases, symetrique, au centre vide', () => {
    const grille = peinte(forme('rond', [20, 20], [35, 35], { plein: false, couleur: 8 }))
    const texte = enTexte(grille, 20, 20, 16, 16)
    expect(texte.map((l) => l.length)).toEqual(Array(16).fill(16))
    // Symetrie gauche-droite et haut-bas.
    expect(texte.map((l) => [...l].reverse().join(''))).toEqual(texte)
    expect([...texte].reverse()).toEqual(texte)
    // Le centre est vide, l'anneau fait 2 cases au milieu de chaque bord.
    expect(texte[7]?.slice(2, 14)).toBe('............')
    expect(texte[7]?.slice(0, 2)).toBe('88')
    expect(texte[0]).toContain('8')
  })

  it('contour plus epais que le rayon : un disque plein', () => {
    const contour = peinte(forme('rond', [20, 20], [25, 25], { plein: false, epaisseur: 1 }))
    expect(contour).toEqual(peinte(forme('rond', [20, 20], [25, 25])))
  })

  it('contour d’un rond de 7 cases (disque interieur de 3) : le haut plein, le milieu creux', () => {
    const grille = peinte(forme('rond', [20, 20], [26, 26], { plein: false }))
    expect(enTexte(grille, 20, 20, 7, 1)[0]).toBe('..111..')
    expect(enTexte(grille, 20, 23, 7, 1)[0]).toBe('11...11')
  })

  it('rogne hors grille', () => {
    expect(casesColorees(peinte(forme('rond', [310, 100], [330, 120])))).toBeGreaterThan(0)
    expect(casesColorees(peinte(forme('rond', [100, 230], [100, 249])))).toBeGreaterThan(0)
  })
})
