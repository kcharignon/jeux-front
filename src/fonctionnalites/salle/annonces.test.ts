import { describe, expect, it } from 'vitest'

import type { JoueurDansSalle } from '../../api/types'
import { annoncesDeDifference } from './annonces'

const j = (pseudo: string, estMoi = false): JoueurDansSalle => ({ pseudo, estHote: false, estMoi })

describe('annoncesDeDifference', () => {
  it("n'annonce rien a la premiere lecture", () => {
    expect(annoncesDeDifference(null, [j('Léa', true), j('Tom')])).toEqual([])
  })

  it('annonce un arrivant et un partant, par leur pseudo', () => {
    expect(annoncesDeDifference([j('Léa', true), j('Tom')], [j('Léa', true), j('Zoé')])).toEqual([
      'Zoé a rejoint la salle.',
      'Tom a quitté la salle.',
    ])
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
