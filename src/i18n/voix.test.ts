// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { fr } from './fr'

// Test de voix (docs/principes-produit.md) : tutoiement, phrases courtes, pas de « ! », pas de terme technique.
function textes(objet: object, chemin = ''): [string, string][] {
  return Object.entries(objet).flatMap(([cle, valeur]) =>
    typeof valeur === 'string'
      ? [[`${chemin}${cle}`, valeur] as [string, string]]
      : textes(valeur as object, `${chemin}${cle}.`),
  )
}

const TOUS = textes(fr)
const TERMES_TECHNIQUES = [
  'uuid',
  'token',
  'jeton',
  'serveur',
  'requête',
  'session',
  'authentif',
  'déconnecter',
  'bug',
  'cookie',
]
const IMPERATIFS_EN_EZ = /\b(?!chez\b|assez\b|nez\b|rez\b)[a-zàâçéèêëîïôûùüÿ'’-]+ez\b/i

describe("voix des textes de l'interface", () => {
  it('trouve des textes a verifier', () => {
    expect(TOUS.length).toBeGreaterThan(10)
  })

  describe.each(TOUS)('%s', (_cle, texte) => {
    it('est du francais correct : pas de « ! » ni de vouvoiement en -ez', () => {
      expect(texte).not.toContain('!')
      expect(texte).not.toMatch(IMPERATIFS_EN_EZ)
      expect(texte.toLowerCase()).not.toMatch(/\bvous\b|\bvotre\b|\bvos\b/)
    })

    it('tient en phrases de 15 mots au plus', () => {
      const tropLongues = texte
        .split(/(?<=[.?…])\s+/)
        .filter((phrase) => phrase.split(/\s+/).filter(Boolean).length > 15)
      expect(tropLongues).toEqual([])
    })

    it("n'emploie aucun terme technique", () => {
      const trouves = TERMES_TECHNIQUES.filter((terme) => texte.toLowerCase().includes(terme))
      expect(trouves).toEqual([])
    })
  })
})
