import { afterEach, describe, expect, it } from 'vitest'

import { FauxBack } from '../../tests/faux-back'
import { monterApplication, type ApplicationMontee } from '../../tests/monter-application'
import { creerStubFauxBack } from '../../tests/stub-api'
import { CLE_JOUEUR } from '../fonctionnalites/session/stockage'

let app: ApplicationMontee | null = null
afterEach(() => {
  app?.demonter()
  app = null
})

describe('AccueilView', () => {
  it('dit bonjour au joueur reconnu, sous son pseudo', async () => {
    // Given un joueur connu du back
    const back = new FauxBack()
    localStorage.setItem(CLE_JOUEUR, back.ajouterJoueur('Léa'))

    // When il ouvre l'accueil
    app = await monterApplication(creerStubFauxBack(back), '/')

    // Then un seul titre le salue, et la page est decorative a part ca
    expect(app.page.findAll('h1')).toHaveLength(1)
    expect(app.page.get('h1').text()).toBe('Salut Léa')
  })
})
