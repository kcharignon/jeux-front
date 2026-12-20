// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { Moi, Salle } from '../../api/types'
import { resoudreArrivee } from './arrivee'

function salle(code: string): Salle {
  return {
    code,
    capacite: 8,
    expireLe: '2026-12-20T21:30:00+00:00',
    seq: 1,
    joueurs: [{ id: 'LEA2LEA2', pseudo: 'Léa', estHote: true, estMoi: true }],
    partie: null,
  }
}

describe('resoudreArrivee', () => {
  it('affiche la salle rendue par `moi` quand le joueur y est deja, sans appel de plus', () => {
    const courante = salle('K7M2QX')
    const moi: Moi = { pseudo: 'Léa', salleCourante: courante }
    expect(resoudreArrivee(moi, 'K7M2QX')).toEqual({ action: 'afficher', salle: courante })
  })

  it("rejoint quand le joueur n'est dans aucune salle", () => {
    expect(resoudreArrivee({ pseudo: 'Léa', salleCourante: null }, 'K7M2QX')).toEqual({
      action: 'rejoindre',
    })
  })

  it('demande quand le joueur est dans une autre salle : jamais de depart silencieux', () => {
    const moi: Moi = { pseudo: 'Léa', salleCourante: salle('P4R8TN') }
    expect(resoudreArrivee(moi, 'K7M2QX')).toEqual({ action: 'choisir', salleActuelle: 'P4R8TN' })
  })
})
