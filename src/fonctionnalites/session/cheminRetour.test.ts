// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { codeDuCheminRetour, nettoyerCheminRetour } from './cheminRetour'

describe('nettoyerCheminRetour', () => {
  it.each([
    ['/', '/'],
    ['/salle/K7M2QX', '/salle/K7M2QX'],
    ['/salle/k7m2qx', '/salle/K7M2QX'],
    // L'ecran de jeu d'une salle ramene a la salle : on y entre toujours par elle
    ['/salle/K7M2QX/jeu', '/salle/K7M2QX'],
  ])('accepte %s', (brut, attendu) => {
    expect(nettoyerCheminRetour(brut)).toBe(attendu)
  })

  it.each([
    '//evil.test',
    '//evil.test/salle/K7M2QX',
    'https://evil.test',
    'https://evil.test/salle/K7M2QX',
    'javascript:alert(1)',
    '/salle/../x',
    '/salle/K7M2QX/../../x',
    '/salle/K7M2QX/autre',
    '/salle/K7M2QX/jeu/x',
    '/salle/K7M2QXA',
    '/salle/K7M2Q',
    '/salle/K7M2Q0',
    '/salle/K7M2QI',
    '/salle/%2e%2e%2f',
    '/salle/K7M2QX?x=1',
    '/salle/K7M2QX#x',
    '/salle\\K7M2QX',
    '/design',
    '/pseudo',
    '',
    'salle/K7M2QX',
  ])('retombe sur / pour %s', (brut) => {
    expect(nettoyerCheminRetour(brut)).toBe('/')
  })

  it("retombe sur / pour ce qui n'est pas du texte", () => {
    expect(nettoyerCheminRetour(undefined)).toBe('/')
    expect(nettoyerCheminRetour(null)).toBe('/')
    expect(nettoyerCheminRetour(42)).toBe('/')
    expect(nettoyerCheminRetour({})).toBe('/')
  })

  it('prend le premier quand le parametre est repete', () => {
    expect(nettoyerCheminRetour(['/salle/K7M2QX', '//evil.test'])).toBe('/salle/K7M2QX')
  })
})

describe('codeDuCheminRetour', () => {
  it("rend le code d'une salle, sinon null", () => {
    expect(codeDuCheminRetour('/salle/K7M2QX')).toBe('K7M2QX')
    expect(codeDuCheminRetour('/')).toBeNull()
  })
})
