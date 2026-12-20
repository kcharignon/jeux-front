import { describe, expect, it } from 'vitest'

import { casesColorees, enTexte, forme, grilleVierge, poser } from '../../../tests/dessin'
import { peindreForme } from './formes'
import { remplirZone } from './remplissage'
import { HAUTEUR, LARGEUR } from './types'

describe('remplirZone', () => {
  it('remplit toute la feuille vierge, coins compris', () => {
    const grille = grilleVierge()
    remplirZone(grille, 150, 100, 3)
    expect(grille.every((c) => c === 3)).toBe(true)
  })

  it('part d’un coin : en haut a gauche comme en bas a droite', () => {
    const haut = grilleVierge()
    remplirZone(haut, 0, 0, 5)
    const bas = grilleVierge()
    remplirZone(bas, LARGEUR - 1, HAUTEUR - 1, 5)
    expect(haut).toEqual(bas)
    expect(casesColorees(haut)).toBe(LARGEUR * HAUTEUR)
  })

  it('ne change rien quand la case a deja la couleur demandee', () => {
    const grille = grilleVierge()
    poser(grille, 10, 10, 4)
    const avant = grille.slice()
    remplirZone(grille, 10, 10, 4)
    remplirZone(grille, 0, 0, 0)
    expect(grille).toEqual(avant)
  })

  it('reste dans une forme fermee : l’interieur change, l’exterieur et le contour non', () => {
    const grille = grilleVierge()
    peindreForme(grille, forme('carre', [10, 10], [19, 19], { plein: false, couleur: 1 }))
    remplirZone(grille, 15, 15, 2)
    expect(enTexte(grille, 9, 9, 12, 12)).toEqual([
      '............',
      '.1111111111.',
      '.1111111111.',
      '.1122222211.',
      '.1122222211.',
      '.1122222211.',
      '.1122222211.',
      '.1122222211.',
      '.1122222211.',
      '.1111111111.',
      '.1111111111.',
      '............',
    ])
    // Dehors : toujours le fond.
    remplirZone(grille, 0, 0, 3)
    expect(grille[15 * LARGEUR + 15]).toBe(2)
    expect(grille[0]).toBe(3)
  })

  it('ne passe pas en diagonale : seuls les 4 voisins comptent', () => {
    const grille = grilleVierge()
    poser(grille, 1, 0, 1)
    poser(grille, 0, 1, 1)
    remplirZone(grille, 0, 0, 2)
    expect(enTexte(grille, 0, 0, 3, 3)).toEqual(['21.', '1..', '...'])
  })

  it('exige exactement la meme couleur : une zone voisine d’une autre couleur n’est pas touchee', () => {
    const grille = grilleVierge()
    grille.fill(3, 0, LARGEUR * 10)
    grille.fill(4, LARGEUR * 10, LARGEUR * 20)
    remplirZone(grille, 5, 5, 9)
    expect(grille[9 * LARGEUR + 100]).toBe(9)
    expect(grille[10 * LARGEUR + 100]).toBe(4)
    expect(grille[20 * LARGEUR + 100]).toBe(0)
  })

  it('recolore une zone coloree (pas seulement le fond)', () => {
    const grille = grilleVierge()
    peindreForme(grille, forme('carre', [10, 10], [29, 29], { couleur: 6 }))
    remplirZone(grille, 20, 20, 7)
    expect(casesColorees(grille)).toBe(400)
    expect(grille.filter((c) => c === 7)).toHaveLength(400)
  })

  it('suit un couloir en serpentin, par les deux bouts de chaque ligne', () => {
    const grille = grilleVierge()
    // Des murs horizontaux aux lignes 2, 4, 6… avec une ouverture alternativement a droite puis a gauche.
    const murs = new Set<number>()
    for (let y = 2, droite = true; y < 20; y += 2, droite = !droite) {
      for (let x = 0; x < LARGEUR; x++) {
        const ouvert = droite ? x >= LARGEUR - 3 : x < 3
        if (!ouvert) {
          poser(grille, x, y, 1)
          murs.add(y * LARGEUR + x)
        }
      }
    }
    // Mur plein sous le serpentin : le remplissage ne descend pas plus bas.
    grille.fill(1, 20 * LARGEUR, 21 * LARGEUR)
    remplirZone(grille, 0, 0, 2)
    const remplies = grille.filter((c) => c === 2).length
    expect(remplies).toBe(20 * LARGEUR - murs.size)
    expect(grille[21 * LARGEUR]).toBe(0)
  })

  it('traite une zone qui touche tous les bords sans deborder', () => {
    const grille = grilleVierge()
    remplirZone(grille, 0, 0, 1)
    expect(grille).toHaveLength(LARGEUR * HAUTEUR)
    expect(grille.filter((c) => c === 1)).toHaveLength(LARGEUR * HAUTEUR)
  })
})
