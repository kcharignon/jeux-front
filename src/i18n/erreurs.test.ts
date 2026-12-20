// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { CODES_ERREUR, ErreurApi } from '../api/erreurs'
import { codeDeErreur, formaterDuree, texteErreur } from './erreurs'
import { fr } from './fr'

describe('texteErreur', () => {
  it.each(CODES_ERREUR)('a trois phrases pour le code %s', (code) => {
    const texte = texteErreur(new ErreurApi(code, 400))
    expect(texte.passe).not.toBe('')
    expect(texte.sauf).not.toBe('')
    expect(texte.faire).not.toBe('')
    expect(texte).toEqual({ ...fr.erreurs[code], faire: expect.any(String) })
  })

  it('traduit une coupure reseau', () => {
    expect(texteErreur(new ErreurApi('RESEAU', null)).passe).toBe(
      'On n’arrive pas à joindre le site.',
    )
  })

  it("traduit une erreur inconnue ou une erreur qui n'en est pas une par le texte « Ça n'a pas marché »", () => {
    expect(texteErreur(new ErreurApi('INCONNU', 502)).passe).toBe('Ça n’a pas marché.')
    expect(texteErreur(new Error('boum')).passe).toBe('Ça n’a pas marché.')
    expect(codeDeErreur('texte')).toBe('INCONNU')
  })

  it('dit combien de temps attendre sur TROP_DE_REQUETES (Retry-After)', () => {
    expect(texteErreur(new ErreurApi('TROP_DE_REQUETES', 429, 7)).faire).toBe(
      'Réessaie dans 7 secondes.',
    )
    expect(texteErreur(new ErreurApi('TROP_DE_REQUETES', 429, 540)).faire).toBe(
      'Réessaie dans 9 minutes.',
    )
    expect(texteErreur(new ErreurApi('TROP_DE_REQUETES', 429, null)).faire).toBe(
      'Réessaie dans un instant.',
    )
  })
})

describe('formaterDuree', () => {
  it.each([
    [null, 'un instant'],
    [0, 'un instant'],
    [1, '1 seconde'],
    [2, '2 secondes'],
    [90, '90 secondes'],
    [91, '2 minutes'],
    [540, '9 minutes'],
    [541, '10 minutes'],
  ])('%s secondes se lit « %s »', (secondes, attendu) => {
    expect(formaterDuree(secondes)).toBe(attendu)
  })
})
