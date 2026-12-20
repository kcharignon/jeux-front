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

describe('NonTrouveView', () => {
  it("montre une page « introuvable » en trois phrases, avec un retour a l'accueil, meme sans pseudo", async () => {
    // Given un visiteur sans pseudo qui tombe sur une adresse inconnue (page publique : pas de redirection)
    app = await monterApplication(creerStubFauxBack(new FauxBack()), '/nimporte-quoi')
    await app.attendre()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await app.attendre()

    // Then il lit les trois phrases et peut revenir
    expect(app.router.currentRoute.value.path).toBe('/nimporte-quoi')
    expect(app.page.text()).toContain('Cette page n’existe pas.')
    expect(app.page.text()).toContain('Tu n’as rien perdu.')
    expect(app.page.get('a').attributes('href')).toBe('/')
    expect(app.page.get('a').text()).toBe('Retour à l’accueil')
  })

  it("n'est pas une erreur pour un joueur connu", async () => {
    const back = new FauxBack()
    localStorage.setItem(CLE_JOUEUR, back.ajouterJoueur('Léa'))
    app = await monterApplication(creerStubFauxBack(back), '/sallon/K7M2QX')
    await new Promise((resolve) => setTimeout(resolve, 0))
    await app.attendre()
    expect(app.page.text()).toContain('Cette page n’existe pas.')
  })
})
