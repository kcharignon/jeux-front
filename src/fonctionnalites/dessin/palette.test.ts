import { afterEach, describe, expect, it, vi } from 'vitest'

import { grilleVierge, poser } from '../../../tests/dessin'
import {
  grilleEnImageData,
  grilleEnPixels,
  NOMS_COULEURS,
  palettePixels,
  PALETTES,
  remplirPixels,
  teinteSur,
  type Theme,
} from './palette'
import { HAUTEUR, LARGEUR, NOMBRE_COULEURS } from './types'

const THEMES: Theme[] = ['clair', 'sombre']

function rvb(indice: number, theme: Theme): [number, number, number] {
  const palette = palettePixels(theme)
  return [
    palette[indice * 3] as number,
    palette[indice * 3 + 1] as number,
    palette[indice * 3 + 2] as number,
  ]
}

/** Luminance relative (WCAG) et contraste entre deux couleurs. */
function luminance([r, v, b]: [number, number, number]): number {
  const lineaire = (octet: number) => {
    const c = octet / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lineaire(r) + 0.7152 * lineaire(v) + 0.0722 * lineaire(b)
}
function contraste(a: [number, number, number], b: [number, number, number]): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (clair + 0.05) / (sombre + 0.05)
}

afterEach(() => vi.unstubAllGlobals())

describe.each(THEMES)('palette %s', (theme) => {
  it('a 16 teintes valides, des noms pour chacune, le blanc (fond) en premier', () => {
    expect(PALETTES[theme]).toHaveLength(NOMBRE_COULEURS)
    expect(NOMS_COULEURS).toHaveLength(NOMBRE_COULEURS)
    for (const teinte of PALETTES[theme]) expect(teinte).toMatch(/^#[0-9A-F]{6}$/)
    expect(NOMS_COULEURS[0]).toBe('blanc')
    expect(NOMS_COULEURS[1]).toBe('noir')
  })

  it('n’a pas deux couleurs trop proches : elles se distinguent a l’oeil', () => {
    for (let a = 0; a < NOMBRE_COULEURS; a++) {
      for (let b = a + 1; b < NOMBRE_COULEURS; b++) {
        const [ra, va, ba] = rvb(a, theme)
        const [rb, vb, bb] = rvb(b, theme)
        const distance = Math.hypot(ra - rb, va - vb, ba - bb)
        expect(distance, `${NOMS_COULEURS[a]} / ${NOMS_COULEURS[b]}`).toBeGreaterThan(30)
      }
    }
  })

  it('chaque couleur se detache de la feuille (contraste d’au moins 1,3, 3 pour les foncees)', () => {
    const feuille = rvb(0, theme)
    for (let indice = 1; indice < NOMBRE_COULEURS; indice++) {
      const ratio = contraste(rvb(indice, theme), feuille)
      expect(ratio, `${NOMS_COULEURS[indice]}`).toBeGreaterThanOrEqual(1.3)
    }
    for (const indice of [1, 3, 4, 8, 11, 12, 14]) {
      expect(
        contraste(rvb(indice, theme), feuille),
        `${NOMS_COULEURS[indice]}`,
      ).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('grilleEnPixels', () => {
  it('traduit chaque case en pixel RGBA opaque avec la palette du theme', () => {
    const grille = grilleVierge()
    poser(grille, 0, 0, 4)
    poser(grille, LARGEUR - 1, HAUTEUR - 1, 11)
    for (const theme of THEMES) {
      const pixels = grilleEnPixels(grille, theme)
      expect(pixels).toHaveLength(LARGEUR * HAUTEUR * 4)
      expect([...pixels.subarray(0, 4)]).toEqual([...rvb(4, theme), 255])
      expect([...pixels.subarray(4, 8)]).toEqual([...rvb(0, theme), 255])
      expect([...pixels.subarray(-4)]).toEqual([...rvb(11, theme), 255])
      expect(pixels.every((valeur, k) => k % 4 !== 3 || valeur === 255)).toBe(true)
    }
  })

  it('le rouge du theme clair est #E23B3B', () => {
    expect(rvb(4, 'clair')).toEqual([0xe2, 0x3b, 0x3b])
  })
})

describe('remplirPixels', () => {
  it('ecrit dans le tampon donne, sans en creer un autre, et ecrase ce qui y etait', () => {
    const tampon = new Uint8ClampedArray(LARGEUR * HAUTEUR * 4).fill(9)
    const grille = grilleVierge()
    poser(grille, 2, 0, 4)
    remplirPixels(grille, 'clair', tampon)
    expect([...tampon.subarray(8, 12)]).toEqual([...rvb(4, 'clair'), 255])
    expect([...tampon.subarray(0, 4)]).toEqual([...rvb(0, 'clair'), 255])
  })
})

describe.each(THEMES)('teinteSur (%s)', (theme) => {
  it('choisit pour chaque couleur une coche qui s’y lit (contraste d’au moins 3)', () => {
    for (let indice = 0; indice < NOMBRE_COULEURS; indice++) {
      const teinte = PALETTES[theme][indice] as string
      const coche = teinteSur(teinte)
      const rvbCoche: [number, number, number] = [1, 3, 5].map((d) =>
        Number.parseInt(coche.slice(d, d + 2), 16),
      ) as [number, number, number]
      expect(
        contraste(rvbCoche, rvb(indice, theme)),
        `${NOMS_COULEURS[indice]}`,
      ).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('grilleEnImageData', () => {
  it('construit un ImageData de 320 × 240 avec les pixels du theme', () => {
    const construit: { donnees: Uint8ClampedArray; largeur: number; hauteur: number }[] = []
    vi.stubGlobal(
      'ImageData',
      class {
        constructor(donnees: Uint8ClampedArray, largeur: number, hauteur: number) {
          construit.push({ donnees, largeur, hauteur })
        }
      },
    )
    const grille = grilleVierge()
    poser(grille, 1, 0, 1)
    grilleEnImageData(grille, 'sombre')
    expect(construit).toHaveLength(1)
    expect([construit[0]?.largeur, construit[0]?.hauteur]).toEqual([320, 240])
    expect([...(construit[0]?.donnees.subarray(4, 8) ?? [])]).toEqual([...rvb(1, 'sombre'), 255])
  })
})
