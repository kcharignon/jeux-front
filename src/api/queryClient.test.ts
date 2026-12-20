import { describe, expect, it } from 'vitest'

import { ErreurApi } from './erreurs'
import { creerQueryClient } from './queryClient'

describe('creerQueryClient', () => {
  const options = creerQueryClient().getDefaultOptions()
  const retry = options.queries?.retry as (nombre: number, erreur: unknown) => boolean
  const delai = options.queries?.retryDelay as (nombre: number) => number

  it('retente deux fois seulement, et seulement apres une coupure reseau', () => {
    const coupure = new ErreurApi('RESEAU', null)
    expect(retry(0, coupure)).toBe(true)
    expect(retry(1, coupure)).toBe(true)
    expect(retry(2, coupure)).toBe(false)
  })

  it('ne retente jamais une reponse du back (4xx, 5xx) ni une erreur inattendue', () => {
    expect(retry(0, new ErreurApi('SALLE_PLEINE', 409))).toBe(false)
    expect(retry(0, new ErreurApi('ERREUR_INTERNE', 500))).toBe(false)
    expect(retry(0, new ErreurApi('TROP_DE_REQUETES', 429, 7))).toBe(false)
    expect(retry(0, new Error('boum'))).toBe(false)
  })

  it('attend un peu plus a chaque tentative et ne retente pas une ecriture', () => {
    expect([delai(0), delai(1), delai(2)]).toEqual([500, 1000, 2000])
    expect(options.mutations?.retry).toBe(false)
  })
})
