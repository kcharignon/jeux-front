import { describe, expect, it } from 'vitest'

import { consommerSorties } from '../../tests/sortie'
import { interpoler, t, type CleTexte } from '.'

describe('t', () => {
  it('rend le texte de la cle', () => {
    // Given une cle existante, When on la demande, Then on obtient son texte
    expect(t('commun.patienter')).toBe('Un instant…')
  })

  it("avertit et rend la cle quand elle n'existe pas", () => {
    // Given une cle inconnue (forcee par un cast), When on la demande
    const resultat = t('nexiste.pas' as CleTexte)

    // Then la cle revient telle quelle et un avertissement a ete emis (reclame ici, sinon le test echoue)
    expect(resultat).toBe('nexiste.pas')
    expect(consommerSorties()).toEqual(['console.warn([i18n] cle de texte absente : nexiste.pas)'])
  })

  it('remplace les parametres entre accolades', () => {
    // Given un texte avec un parametre (cle ajoutee a fr.ts avec les ecrans), When on le rend
    // Then on verifie la mecanique d'interpolation avec un texte de test passe par un cast
    expect(interpoler('Salle {code}', { code: 'K7M2QX' })).toBe('Salle K7M2QX')
  })

  it('avertit quand un parametre manque et laisse le repere en place', () => {
    // Given un parametre non fourni, When on interpole
    const resultat = interpoler('Salle {code}', {})

    // Then le repere reste visible et un avertissement est emis
    expect(resultat).toBe('Salle {code}')
    expect(consommerSorties()).toHaveLength(1)
  })
})
