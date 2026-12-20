import { HAUTEUR, LARGEUR, NOMBRE_COULEURS, type Grille } from './types'

// Les 16 couleurs (indice : nom) : 0 blanc (fond, gomme), 1 noir, 2 gris clair, 3 gris fonce, 4 rouge, 5 orange, 6 jaune,
// 7 vert clair, 8 vert fonce, 9 turquoise, 10 bleu clair, 11 bleu fonce, 12 violet, 13 rose, 14 marron, 15 beige.
// Les NOMS et les indices viennent du jeu ; les teintes sont au front. La feuille reste claire dans les deux themes (c'est du
// papier) : le theme sombre l'adoucit (moins d'eblouissement) et fonce un peu le gris clair et le beige pour qu'ils s'en
// detachent encore. Contraste de chaque couleur avec sa feuille et ecart entre couleurs : verifies par les tests.

export type Theme = 'clair' | 'sombre'

export const NOMS_COULEURS = [
  'blanc',
  'noir',
  'gris clair',
  'gris foncé',
  'rouge',
  'orange',
  'jaune',
  'vert clair',
  'vert foncé',
  'turquoise',
  'bleu clair',
  'bleu foncé',
  'violet',
  'rose',
  'marron',
  'beige',
] as const

export const PALETTES: Readonly<Record<Theme, readonly string[]>> = {
  clair: [
    '#FFFFFF',
    '#1E1E24',
    '#C4C8CE',
    '#5F646C',
    '#E23B3B',
    '#F28A1E',
    '#F7D117',
    '#8CD23C',
    '#1F7A3A',
    '#17B3B0',
    '#5CB7F2',
    '#2447B8',
    '#8A4FD0',
    '#F27AB3',
    '#8A5428',
    '#E8CFA0',
  ],
  sombre: [
    '#F3EFE6',
    '#1E1E24',
    '#B4B8BE',
    '#5F646C',
    '#E23B3B',
    '#F28A1E',
    '#F5CC12',
    '#86CC36',
    '#1F7A3A',
    '#17A8A5',
    '#58B2EC',
    '#2447B8',
    '#8A4FD0',
    '#F274AE',
    '#8A5428',
    '#DCC18E',
  ],
}

/** Les couleurs d'une palette en octets R, V, B (3 par couleur). */
export function palettePixels(theme: Theme): Uint8Array {
  const octets = new Uint8Array(NOMBRE_COULEURS * 3)
  PALETTES[theme].forEach((teinte, indice) => {
    octets.set(
      [1, 3, 5].map((debut) => Number.parseInt(teinte.slice(debut, debut + 2), 16)),
      indice * 3,
    )
  })
  return octets
}

/** Ecrit la grille en pixels RGBA opaques dans `pixels` (4 octets par case) : permet de reutiliser le meme tampon a chaque image. */
export function remplirPixels(grille: Grille, theme: Theme, pixels: Uint8ClampedArray): void {
  const palette = palettePixels(theme)
  for (let k = 0; k < LARGEUR * HAUTEUR; k++) {
    const base = (grille[k] as number) * 3
    pixels[4 * k] = palette[base] as number
    pixels[4 * k + 1] = palette[base + 1] as number
    pixels[4 * k + 2] = palette[base + 2] as number
    pixels[4 * k + 3] = 255
  }
}

/** La grille en pixels RGBA (4 octets par case, opaques), prets pour un `ImageData`. */
export function grilleEnPixels(grille: Grille, theme: Theme): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(LARGEUR * HAUTEUR * 4)
  remplirPixels(grille, theme, pixels)
  return pixels
}

/** La grille dessinee, 1 case = 1 pixel : a poser sur un canevas de 320 × 240 (`putImageData`), puis a agrandir en CSS. */
export function grilleEnImageData(grille: Grille, theme: Theme): ImageData {
  return new ImageData(grilleEnPixels(grille, theme), LARGEUR, HAUTEUR)
}

const ENCRE = '#1E1E24'
const PAPIER = '#FFFFFF'

function luminance(teinte: string): number {
  const [r, v, b] = [1, 3, 5].map((debut) => {
    const c = Number.parseInt(teinte.slice(debut, debut + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * v + 0.0722 * b
}

/** L'encre ou le blanc, selon ce qui se lit le mieux sur cette couleur (une coche, un point) : contraste d'au moins 3. */
export function teinteSur(teinte: string): string {
  return luminance(teinte) > 0.18 ? ENCRE : PAPIER
}
