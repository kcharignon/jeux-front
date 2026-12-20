import { describe, expect, it } from 'vitest'

import type { JoueurDansSalle } from '../../api/types'
import { annoncesDeDifference } from './annonces'

// L'identifiant public d'un membre se deduit du pseudo d'ORIGINE : `j('Tom', 'Thomas')` est le membre « Tom » rebaptise.
const ID: Record<string, string> = {
  Léa: 'LEA2LEA2',
  Tom: 'TOM2TOM2',
  Max: 'MAX2MAX2',
  Zoé: 'ZOE2ZOE2',
  Eva: 'EVA2EVA2',
}
const j = (origine: string, pseudo = origine, estMoi = false): JoueurDansSalle => ({
  id: ID[origine] ?? origine.toUpperCase().padEnd(8, '2').slice(0, 8),
  pseudo,
  estHote: false,
  estMoi,
})
const moi = j('Léa', 'Léa', true)

describe('annoncesDeDifference', () => {
  it("n'annonce rien a la premiere lecture", () => {
    expect(annoncesDeDifference(null, [moi, j('Tom')])).toEqual([])
  })

  it('annonce un arrivant et un partant, par leur pseudo', () => {
    expect(annoncesDeDifference([moi, j('Tom'), j('Max')], [moi, j('Max'), j('Zoé')])).toEqual([
      'Tom a quitté la salle.',
      'Zoé a rejoint la salle.',
    ])
  })

  it('ne dit rien quand la liste ne change pas', () => {
    const liste = [moi, j('Tom')]
    expect(annoncesDeDifference(liste, [...liste])).toEqual([])
  })

  it("n'annonce pas le joueur lui-meme (arrivee, depart, renommage)", () => {
    expect(annoncesDeDifference([j('Tom')], [j('Tom'), moi])).toEqual([])
    expect(annoncesDeDifference([moi, j('Tom')], [j('Tom')])).toEqual([])
    expect(annoncesDeDifference([moi, j('Tom')], [j('Léa', 'Léa2', true), j('Tom')])).toEqual([])
  })

  it('rend un pseudo piege tel quel, en texte', () => {
    expect(annoncesDeDifference([moi], [moi, j('Tom', '<b>x</b>')])).toEqual([
      '<b>x</b> a rejoint la salle.',
    ])
  })
})

describe("annoncesDeDifference : un pseudo qui change n'est ni un depart ni une arrivee", () => {
  it("annonce le nouveau nom de quelqu'un, reconnu par son identifiant", () => {
    expect(
      annoncesDeDifference([moi, j('Tom'), j('Max')], [moi, j('Tom', 'Thomas'), j('Max')]),
    ).toEqual(['Tom s’appelle maintenant Thomas.'])
  })

  it('reconnait deux personnes qui changent en meme temps', () => {
    expect(
      annoncesDeDifference(
        [moi, j('Tom'), j('Max')],
        [moi, j('Tom', 'Thomas'), j('Max', 'Maxime')],
      ),
    ).toEqual(['Tom s’appelle maintenant Thomas.', 'Max s’appelle maintenant Maxime.'])
  })

  it('un changement de casse seul est annonce aussi', () => {
    expect(annoncesDeDifference([moi, j('Tom', 'tom')], [moi, j('Tom', 'Tom')])).toEqual([
      'tom s’appelle maintenant Tom.',
    ])
  })

  it('un changement de pseudo et une arrivee ensemble', () => {
    expect(annoncesDeDifference([moi, j('Tom')], [moi, j('Tom', 'Thomas'), j('Zoé')])).toEqual([
      'Tom s’appelle maintenant Thomas.',
      'Zoé a rejoint la salle.',
    ])
  })

  it('un changement de pseudo et un depart, a deux endroits differents', () => {
    expect(
      annoncesDeDifference(
        [moi, j('Tom'), j('Max'), j('Zoé'), j('Eva')],
        [moi, j('Tom', 'Thomas'), j('Max'), j('Eva')],
      ),
    ).toEqual(['Zoé a quitté la salle.', 'Tom s’appelle maintenant Thomas.'])
  })

  it('un depart suivi d’un retour sous le meme pseudo est un depart puis une arrivee (autre identifiant)', () => {
    const revenu: JoueurDansSalle = { ...j('Tom'), id: 'NEWID222' }
    expect(annoncesDeDifference([moi, j('Tom')], [moi, revenu])).toEqual([
      'Tom a quitté la salle.',
      'Tom a rejoint la salle.',
    ])
  })

  it('rend les pseudos pieges tels quels', () => {
    expect(annoncesDeDifference([moi, j('Tom')], [moi, j('Tom', '<i>y</i>')])).toEqual([
      'Tom s’appelle maintenant <i>y</i>.',
    ])
  })
})
