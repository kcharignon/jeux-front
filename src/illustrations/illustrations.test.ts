// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

// Regles du designer (ADR 0009), verifiees sur chaque piece : on lit les fichiers tels qu'ils sont livres.
const dossier = new URL('./', import.meta.url)
const fichiers = readdirSync(dossier).filter((nom) => nom.endsWith('.vue'))
const theme = readFileSync(new URL('../design/theme.css', import.meta.url), 'utf8')

const VIEWBOX = { personnage: '0 0 280 220', icone: '0 0 120 120', scene: '0 0 400 240' } as const
const LIMITE_OCTETS = { personnage: 4096, icone: 2048, scene: 6144 } as const

function genre(nom: string): keyof typeof VIEWBOX {
  if (nom.startsWith('Icone')) return 'icone'
  if (nom.startsWith('Fond')) return 'scene'
  return 'personnage'
}

/** Familles de couleur d'une piece (« corail » pour corail, corail-ombre, corail-lumiere) ; blanc, encre et joue sont des accents. */
function familles(source: string): Set<string> {
  const accents = new Set(['blanc', 'encre', 'joue', 'lumiere'])
  const noms = [...source.matchAll(/var\(--illu-([a-z]+)(?:-[a-z]+)?\)/g)].map((m) => m[1] ?? '')
  return new Set(noms.filter((n) => !accents.has(n)))
}

it('trouve les pieces a verifier', () => {
  expect([...fichiers].sort()).toEqual(
    [
      'IllustrationAttente.vue',
      'IllustrationErreur.vue',
      'FondScene.vue',
      'IllustrationHeros.vue',
      'IconeCartes.vue',
      'IconeDe.vue',
      'IconePion.vue',
      'IllustrationIntrouvable.vue',
    ].sort(),
  )
})

describe.each(fichiers)('%s', (nom) => {
  const source = readFileSync(new URL(nom, dossier), 'utf8')
  const type = genre(nom)

  it('est un seul svg decoratif, sans accessibilite parasite', () => {
    expect(source.match(/<svg\b/g)).toHaveLength(1)
    expect(source).toContain('aria-hidden="true"')
    expect(source).toContain('focusable="false"')
    expect(source).not.toMatch(/<title|<desc|\brole=|aria-label/)
  })

  it('respecte la grille de son genre', () => {
    expect(source).toContain(`viewBox="${VIEWBOX[type]}"`)
    expect(Buffer.byteLength(source)).toBeLessThan(LIMITE_OCTETS[type])
  })

  it("n'a ni texte, ni image, ni style, ni identifiant, ni degrade", () => {
    expect(source).not.toMatch(
      /<text|<tspan|<image|<style|<linearGradient|<radialGradient|<filter|<use|<animate|\bid=/,
    )
  })

  it('ne colore que par les jetons, sans contour sauf le trait fin en currentColor', () => {
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/)
    for (const [, valeur] of source.matchAll(/\bstroke="([^"]*)"/g)) {
      expect(valeur).toBe('currentColor')
    }
    for (const [, valeur] of source.matchAll(/\bfill="([^"]*)"/g)) {
      expect(valeur).toMatch(
        /^(none|currentColor|var\(--(illu|pion)[a-z-]*(, var\(--illu-[a-z-]+\))?\))$/,
      )
    }
  })

  it("n'utilise que des jetons qui existent dans theme.css, en 6 familles de couleur au plus", () => {
    for (const [, jeton] of source.matchAll(/var\(--(illu-[a-z-]+)\)/g)) {
      expect(theme, `--${jeton ?? ''}`).toContain(`--${jeton ?? ''}:`)
    }
    expect(familles(source).size).toBeLessThanOrEqual(6)
  })
})
