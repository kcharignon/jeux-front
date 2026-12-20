import type { Grille } from './types'

// SHA-256 en TypeScript pur (FIPS 180-4) : l'empreinte d'une grille est la meme dans tous les navigateurs, sans `crypto.subtle`
// (absent hors contexte securise) et sans dependance. Les constantes sont calculees avec des entiers exacts (BigInt) plutot que
// recopiees : parties fractionnaires des racines carrees (valeurs initiales) et cubiques (rondes) des premiers nombres premiers.

function premiers(nombre: number): number[] {
  const trouves: number[] = []
  for (let n = 2; trouves.length < nombre; n++) {
    if (trouves.every((p) => n % p !== 0)) trouves.push(n)
  }
  return trouves
}

/** ⌊n^(1/k)⌋ par dichotomie, sur des entiers exacts. */
function racine(n: bigint, k: bigint): bigint {
  let bas = 0n
  let haut = 1n << (BigInt(n.toString(2).length) / k + 1n)
  while (bas < haut) {
    const milieu = (bas + haut + 1n) >> 1n
    if (milieu ** k <= n) bas = milieu
    else haut = milieu - 1n
  }
  return bas
}

const partieFractionnaire = (premier: number, decalage: bigint, k: bigint): number =>
  Number(racine(BigInt(premier) << decalage, k) & 0xffffffffn)

const RONDES = Uint32Array.from(premiers(64), (p) => partieFractionnaire(p, 96n, 3n))
const DEPART = Uint32Array.from(premiers(8), (p) => partieFractionnaire(p, 64n, 2n))

const tourner = (x: number, n: number): number => (x >>> n) | (x << (32 - n))

/** L'empreinte SHA-256 de `octets`, en hexadecimal minuscule (64 caracteres). */
export function sha256(octets: Uint8Array): string {
  const longueur = octets.length
  const total = (longueur + 9 + 63) & ~63
  const bloc = new Uint8Array(total)
  bloc.set(octets)
  bloc[longueur] = 0x80
  const vue = new DataView(bloc.buffer)
  vue.setUint32(total - 8, Math.floor((longueur * 8) / 2 ** 32))
  vue.setUint32(total - 4, (longueur * 8) >>> 0)

  const h = Uint32Array.from(DEPART)
  const w = new Uint32Array(64)
  for (let debut = 0; debut < total; debut += 64) {
    for (let t = 0; t < 16; t++) w[t] = vue.getUint32(debut + 4 * t)
    for (let t = 16; t < 64; t++) {
      const a = w[t - 15] as number
      const b = w[t - 2] as number
      const s0 = tourner(a, 7) ^ tourner(a, 18) ^ (a >>> 3)
      const s1 = tourner(b, 17) ^ tourner(b, 19) ^ (b >>> 10)
      w[t] = ((w[t - 16] as number) + s0 + (w[t - 7] as number) + s1) >>> 0
    }
    let a = h[0] as number
    let b = h[1] as number
    let c = h[2] as number
    let d = h[3] as number
    let e = h[4] as number
    let f = h[5] as number
    let g = h[6] as number
    let i = h[7] as number
    for (let t = 0; t < 64; t++) {
      const s1 = tourner(e, 6) ^ tourner(e, 11) ^ tourner(e, 25)
      const choix = (e & f) ^ (~e & g)
      const t1 = (i + s1 + choix + (RONDES[t] as number) + (w[t] as number)) >>> 0
      const s0 = tourner(a, 2) ^ tourner(a, 13) ^ tourner(a, 22)
      const majorite = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (s0 + majorite) >>> 0
      i = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    const suite = [a, b, c, d, e, f, g, i]
    for (let k = 0; k < 8; k++) h[k] = ((h[k] as number) + (suite[k] as number)) >>> 0
  }
  return Array.from(h, (mot) => mot.toString(16).padStart(8, '0')).join('')
}

/** L'empreinte d'une grille : SHA-256 de ses 76 800 octets (un par case, ligne par ligne, de haut en bas). */
export function empreinteGrille(grille: Grille): string {
  return sha256(grille)
}
