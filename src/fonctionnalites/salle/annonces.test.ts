import { describe, expect, it } from 'vitest'

import type { JoueurDansSalle } from '../../api/types'
import { annoncesDeDifference } from './annonces'

const j = (pseudo: string, estMoi = false): JoueurDansSalle => ({ pseudo, estHote: false, estMoi })

describe('annoncesDeDifference', () => {
  it("n'annonce rien a la premiere lecture", () => {
    expect(annoncesDeDifference(null, [j('Léa', true), j('Tom')])).toEqual([])
  })

  it('annonce un arrivant et un partant, par leur pseudo', () => {
    expect(
      annoncesDeDifference(
        [j('Léa', true), j('Tom'), j('Max')],
        [j('Léa', true), j('Max'), j('Zoé')],
      ),
    ).toEqual(['Tom a quitté la salle.', 'Zoé a rejoint la salle.'])
  })

  it('ne dit rien quand la liste ne change pas', () => {
    const liste = [j('Léa', true), j('Tom')]
    expect(annoncesDeDifference(liste, [...liste])).toEqual([])
  })

  it("n'annonce pas le joueur lui-meme", () => {
    expect(annoncesDeDifference([j('Tom')], [j('Tom'), j('Léa', true)])).toEqual([])
  })

  it('rend un pseudo piege tel quel, en texte', () => {
    expect(annoncesDeDifference([j('Léa', true)], [j('Léa', true), j('<b>x</b>')])).toEqual([
      '<b>x</b> a rejoint la salle.',
    ])
  })
})

describe("annoncesDeDifference : un pseudo qui change n'est ni un depart ni une arrivee", () => {
  it("annonce le nouveau nom de quelqu'un a la meme place", () => {
    expect(
      annoncesDeDifference(
        [j('Léa', true), j('Tom'), j('Max')],
        [j('Léa', true), j('Thomas'), j('Max')],
      ),
    ).toEqual(['Tom s’appelle maintenant Thomas.'])
  })

  it("n'annonce pas son propre changement de pseudo", () => {
    expect(annoncesDeDifference([j('Léa', true), j('Tom')], [j('Léa2', true), j('Tom')])).toEqual(
      [],
    )
  })

  it('reconnait deux personnes qui changent en meme temps', () => {
    expect(
      annoncesDeDifference(
        [j('Léa', true), j('Tom'), j('Max')],
        [j('Léa', true), j('Thomas'), j('Maxime')],
      ),
    ).toEqual(['Tom s’appelle maintenant Thomas.', 'Max s’appelle maintenant Maxime.'])
  })

  it('un changement de casse seul est annonce aussi', () => {
    expect(annoncesDeDifference([j('Léa', true), j('tom')], [j('Léa', true), j('Tom')])).toEqual([
      'tom s’appelle maintenant Tom.',
    ])
  })

  it('un changement de pseudo et une arrivee ensemble', () => {
    expect(
      annoncesDeDifference([j('Léa', true), j('Tom')], [j('Léa', true), j('Thomas'), j('Zoé')]),
    ).toEqual(['Tom s’appelle maintenant Thomas.', 'Zoé a rejoint la salle.'])
  })

  it('un changement de pseudo et un depart, a deux endroits differents', () => {
    expect(
      annoncesDeDifference(
        [j('Léa', true), j('Tom'), j('Max'), j('Zoé'), j('Eva')],
        [j('Léa', true), j('Thomas'), j('Max'), j('Eva')],
      ),
    ).toEqual(['Tom s’appelle maintenant Thomas.', 'Zoé a quitté la salle.'])
  })

  it('rend les pseudos pieges tels quels', () => {
    expect(
      annoncesDeDifference([j('Léa', true), j('Tom')], [j('Léa', true), j('<i>y</i>')]),
    ).toEqual(['Tom s’appelle maintenant <i>y</i>.'])
  })
})
