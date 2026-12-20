// Calculs de contraste WCAG 2.x, utilises par les tests de la palette (jamais par l'application).

export type Rvb = readonly [number, number, number]

export function lireHex(hex: string): Rvb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m?.[1]) throw new Error(`Couleur hexadecimale attendue, recu : ${hex}`)
  const n = Number.parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function lineaire(canal: number): number {
  const c = canal / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance([r, v, b]: Rvb): number {
  return 0.2126 * lineaire(r) + 0.7152 * lineaire(v) + 0.0722 * lineaire(b)
}

/** Rapport de contraste entre deux couleurs, de 1 (identiques) a 21 (noir sur blanc). */
export function contraste(a: Rvb, b: Rvb): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (clair + 0.05) / (sombre + 0.05)
}

/** Couleur obtenue en posant `dessus` avec l'opacite `alpha` sur `dessous`. */
export function melanger(dessus: Rvb, dessous: Rvb, alpha: number): Rvb {
  return [0, 1, 2].map((i) =>
    Math.round(dessus[i as 0 | 1 | 2] * alpha + dessous[i as 0 | 1 | 2] * (1 - alpha)),
  ) as unknown as Rvb
}
