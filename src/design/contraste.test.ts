// @vitest-environment node
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { contraste, lireHex, melanger } from './couleurs'

// On lit theme.css tel quel : le test juge ce qui est reellement livre, pas une copie.
const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
)

function lireVariables(bloc: string): Record<string, string> {
  const variables: Record<string, string> = {}
  for (const [, nom, valeur] of bloc.matchAll(/--([a-z-]+):\s*([^;]+);/g)) {
    if (nom && valeur) variables[nom] = valeur.trim()
  }
  return variables
}

/** Variables du premier bloc dont le selecteur contient `motif` et dont le corps contient `contenu`. */
function variablesDuBloc(motif: string, contenu = ''): Record<string, string> {
  for (const [, selecteur, corps] of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    if (selecteur?.includes(motif) && (corps ?? '').includes(contenu))
      return lireVariables(corps ?? '')
  }
  throw new Error(`Bloc de theme.css introuvable : ${motif}`)
}

const illustrations = variablesDuBloc(':root', '--illu-encre')
const clair = { ...variablesDuBloc("[data-theme='clair']"), ...illustrations }
const sombreSysteme = variablesDuBloc(":root:not([data-theme='clair'])")
const sombreForce = variablesDuBloc("[data-theme='sombre']")
const sombre = { ...clair, ...sombreForce }
const themes = { clair, sombre }

function couleur(theme: Record<string, string>, nom: string) {
  const valeur = theme[nom]
  if (!valeur) throw new Error(`Jeton --${nom} absent`)
  return lireHex(valeur)
}

// [texte, fond] : du texte, 4,5:1 au moins (WCAG AA).
const PAIRES_TEXTE: [string, string][] = [
  ['texte', 'fond'],
  ['texte', 'surface'],
  ['texte', 'surface-douce'],
  ['texte', 'danger-fond'],
  ['texte-doux', 'fond'],
  ['texte-doux', 'surface'],
  ['texte-doux', 'surface-douce'],
  ['sur-primaire', 'primaire'],
  ['sur-primaire', 'primaire-survol'],
  ['accent-texte', 'fond'],
  ['accent-texte', 'surface'],
  ['danger', 'fond'],
  ['danger', 'surface'],
  ['danger', 'danger-fond'],
]

// [element, fond] : bordure de champ, anneau de focus, bouton contre la page : 3:1 au moins (WCAG 1.4.11).
const PAIRES_COMPOSANT: [string, string][] = [
  ['champ-bordure', 'fond'],
  ['champ-bordure', 'surface'],
  ['focus', 'fond'],
  ['focus', 'surface'],
  ['primaire', 'fond'],
]

/** Couleurs `--illu-*` que la scene de fond utilise reellement (lues dans son fichier). */
function couleursDeLaScene(): string[] {
  const svg = readFileSync(new URL('../illustrations/FondScene.vue', import.meta.url), 'utf8')
  return [...new Set([...svg.matchAll(/var\(--(illu-[a-z-]+)\)/g)].map((m) => m[1] ?? ''))]
}

describe('theme.css', () => {
  it('ecrit le theme sombre pareil pour le systeme et pour le choix force', () => {
    expect(sombreSysteme).toEqual(sombreForce)
  })

  it('donne les memes jetons au clair et au sombre', () => {
    expect(Object.keys(sombreForce).sort()).toEqual(
      Object.keys(variablesDuBloc("[data-theme='clair']")).sort(),
    )
  })
})

describe.each(Object.entries(themes))('palette %s', (_nom, theme) => {
  it.each(PAIRES_TEXTE)('texte --%s sur --%s : 4,5:1 au moins', (texte, fond) => {
    expect(contraste(couleur(theme, texte), couleur(theme, fond))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(PAIRES_COMPOSANT)('composant --%s sur --%s : 3:1 au moins', (element, fond) => {
    expect(contraste(couleur(theme, element), couleur(theme, fond))).toBeGreaterThanOrEqual(3)
  })

  it('garde le texte lisible par-dessus la scene de fond, quelle que soit sa couleur', () => {
    // Given l'opacite de la scene (--scene-opacite) et les couleurs que la scene utilise
    const alpha = Number(theme['scene-opacite'])
    const fond = couleur(theme, 'fond')
    const couleursScene = couleursDeLaScene()
    expect(couleursScene.length).toBeGreaterThan(4)

    for (const nom of couleursScene) {
      // When la couleur est posee a cette opacite sur le fond
      const fondAvecScene = melanger(couleur(theme, nom), fond, alpha)
      // Then le texte et le texte doux y gardent 4,5:1
      for (const texte of ['texte', 'texte-doux']) {
        expect(
          contraste(couleur(theme, texte), fondAvecScene),
          `--${texte} sur --${nom} a ${alpha}`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})
