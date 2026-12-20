import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { aleatoire, forme, grilleVierge } from '../../../tests/dessin'
import { empreinteGrille, sha256 } from './empreinte'
import { rejouer } from './rejouer'

const texte = (chaine: string) => new TextEncoder().encode(chaine)
const reference = (octets: Uint8Array) => createHash('sha256').update(octets).digest('hex')

describe('sha256', () => {
  it('donne les empreintes connues du standard', () => {
    expect(sha256(texte(''))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    )
    expect(sha256(texte('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(sha256(texte('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    )
  })

  it('suit l’implementation de reference sur toutes les longueurs autour des blocs de 64 octets', () => {
    const hasard = aleatoire(5)
    for (let longueur = 0; longueur <= 200; longueur++) {
      const octets = Uint8Array.from({ length: longueur }, () => hasard(256))
      expect(sha256(octets), `longueur ${longueur}`).toBe(reference(octets))
    }
  })

  it('suit l’implementation de reference sur une grille entiere', () => {
    const hasard = aleatoire(9)
    const octets = Uint8Array.from({ length: 76800 }, () => hasard(16))
    expect(sha256(octets)).toBe(reference(octets))
  })
})

describe('empreinteGrille', () => {
  it('est le SHA-256 des 76 800 octets de la grille', () => {
    expect(empreinteGrille(grilleVierge())).toBe(reference(new Uint8Array(76800)))
    const grille = rejouer([forme('rond', [20, 20], [80, 80], { couleur: 4 })])
    expect(empreinteGrille(grille)).toBe(reference(grille))
  })

  it('change des qu’une seule case change', () => {
    const grille = grilleVierge()
    const avant = empreinteGrille(grille)
    grille[12345] = 1
    expect(empreinteGrille(grille)).not.toBe(avant)
  })
})
