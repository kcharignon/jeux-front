import { describe, expect, it } from 'vitest'

import { casesColorees, enTexte, forme, grilleVierge, remplir, trait } from '../../../tests/dessin'
import { apercuAction } from './apercu'
import { rejouer } from './rejouer'
import type { Action } from './types'

describe('apercuAction', () => {
  it('montre un trait sans toucher a la grille de base', () => {
    const base = rejouer([forme('carre', [10, 10], [20, 20], { couleur: 2 })])
    const avant = base.slice()
    const copie = grilleVierge()
    const rendu = apercuAction(base, trait([[40, 40]], { couleur: 5 }), copie)
    expect(rendu).toBe(copie)
    expect(base).toEqual(avant)
    expect(enTexte(rendu, 38, 38, 4, 4)).toEqual(['....', '.55.', '.55.', '....'])
    expect(rendu[15 * 320 + 15]).toBe(2)
  })

  it('montre une forme en train d’etre tiree', () => {
    const rendu = apercuAction(
      grilleVierge(),
      forme('rond', [10, 10], [14, 14], { couleur: 9 }),
      grilleVierge(),
    )
    expect(casesColorees(rendu)).toBe(21)
  })

  it('ne change rien pour le pot de peinture, annuler, rien du tout ou une action illegale', () => {
    const base = rejouer([forme('carre', [10, 10], [20, 20], { couleur: 2 })])
    const copie = grilleVierge()
    for (const action of [
      remplir(50, 50, 4),
      { op: 'annuler' },
      null,
      { op: 'trait' },
    ] as (Action | null)[]) {
      expect(apercuAction(base, action, copie)).toEqual(base)
    }
  })
})
