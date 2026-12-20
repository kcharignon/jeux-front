import { focusManager, onlineManager } from '@tanstack/vue-query'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FauxBack } from '../../../tests/faux-back'
import { FauxTempsReel } from '../../../tests/faux-temps-reel'
import { FauxReseau } from '../../../tests/faux-websocket'
import { monterApplication, type ApplicationMontee } from '../../../tests/monter-application'
import { creerStubFauxBack, type StubApi } from '../../../tests/stub-api'
import { messageDeSalle } from '../salle/message'
import { CLE_JOUEUR } from '../session/stockage'
import { ATTENTE_MIN_MS } from './client'
import { fabriqueNavigateur, type FabriqueTempsReel } from './instance'
import { DELAI_BANDEAU_MS, useSalleDirecteStore } from './salleDirecte'

// La salle en direct, de bout en bout cote composants : routeur, stores, cache, garde et session REELS, faux back REST en
// memoire, faux serveur temps reel branche sur ce faux back, faux WebSocket en memoire. On regarde ce que le joueur voit.

const CODE = 'K7M2QX'

interface Banc {
  back: FauxBack
  serveur: FauxTempsReel
  reseau: FauxReseau
  stub: StubApi
  app: ApplicationMontee
  /** L'uuid de Lea, le joueur de l'ecran (factice). */
  lea: string
}

let banc: Banc | null = null

afterEach(() => {
  banc?.app.demonter()
  banc?.serveur.arreter()
  banc = null
  focusManager.setFocused(undefined)
  onlineManager.setOnline(true)
  messageDeSalle.value = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function minuteries() {
  vi.useFakeTimers({
    toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
  })
}

async function avancer(ms: number) {
  await vi.advanceTimersByTimeAsync(ms)
  await flushPromises()
}

/** Lea (l'ecran) est dans la salle avec Tom, le direct est branche sur un faux reseau. */
async function dansLaSalle(pseudos: string[] = ['Tom']): Promise<Banc> {
  minuteries()
  const back = new FauxBack()
  const lea = back.ajouterJoueur('Léa')
  localStorage.setItem(CLE_JOUEUR, lea)
  back.ajouterSalle(CODE, pseudos)
  back.traiter({
    methode: 'POST',
    chemin: `/api/v1/salles/${CODE}/rejoindre`,
    authorization: `Bearer ${lea}`,
    corps: null,
  })
  const serveur = new FauxTempsReel(back)
  const reseau = new FauxReseau(serveur)
  const stub = creerStubFauxBack(back)
  const fabrique: FabriqueTempsReel = {
    ...fabriqueNavigateur(),
    url: 'ws://test/ws',
    creerSocket: reseau.creerSocket,
    hasard: () => 0.5,
  }
  const app = await monterApplication(stub, `/salle/${CODE}`, fabrique)
  banc = { back, serveur, reseau, stub, app, lea }
  await avancer(0)
  return banc
}

const rest = (b: Banc, uuid: string, methode: string, chemin: string, corps: unknown = null) =>
  b.back.traiter({ methode, chemin, authorization: `Bearer ${uuid}`, corps })

/** Un nouveau joueur entre dans la salle depuis un autre appareil. */
function arrive(b: Banc, pseudo: string): string {
  const uuid = b.back.ajouterJoueur(pseudo)
  rest(b, uuid, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
  return uuid
}

const liste = (b: Banc) => b.app.page.get('ul').text()
const annonce = (b: Banc) => b.app.page.get('[role="status"][aria-live="polite"]').text()
const lectures = (b: Banc) => b.stub.appels.filter((a) => a === `GET /api/v1/salles/${CODE}`)
const chemin = (b: Banc) => b.app.router.currentRoute.value.path

describe('la salle en direct', () => {
  it('se met en direct sans relire la salle : un ticket, une connexion, plus de lecture reguliere', async () => {
    const b = await dansLaSalle()
    expect(useSalleDirecteStore().enDirect).toBe(true)
    expect(b.stub.appels.filter((a) => a === 'POST /api/v1/realtime/tickets')).toHaveLength(1)
    expect(b.reseau.sockets).toHaveLength(1)

    await avancer(30_000)
    expect(lectures(b)).toHaveLength(0)
    // La page ne montre aucun bandeau de reconnexion
    expect(b.app.page.text()).not.toContain('On te reconnecte')
  })

  it('montre une arrivee et un renommage tout de suite, et les annonce', async () => {
    const b = await dansLaSalle()
    expect(annonce(b)).toBe('')

    const zoe = arrive(b, 'Zoé')
    await avancer(0)
    expect(liste(b)).toContain('Zoé')
    expect(annonce(b)).toBe('Zoé a rejoint la salle.')

    rest(b, zoe, 'PUT', '/api/v1/moi/pseudo', { pseudo: 'Zoé B.' })
    await avancer(0)
    expect(liste(b)).toContain('Zoé B.')
    expect(liste(b)).not.toMatch(/Zoé(?! B)/)
    expect(annonce(b)).toBe('Zoé s’appelle maintenant Zoé B..')
    expect(lectures(b)).toHaveLength(0)
  })

  it('montre un depart, et le nouvel hote quand c’est l’hote qui part', async () => {
    const b = await dansLaSalle(['Tom', 'Zoé'])
    // Tom est l'hote (premier arrive) : il part, Zoé le devient
    const tom = b.back.salles.get(CODE)!.membres.find((m) => m.pseudo === 'Tom')!
    rest(b, tom.id, 'POST', `/api/v1/salles/${CODE}/quitter`)
    await avancer(0)
    expect(liste(b)).not.toContain('Tom')
    expect(annonce(b)).toBe('Tom a quitté la salle.')
    const ligneZoe = b.app.page.findAll('li').find((li) => li.text().includes('Zoé'))!
    expect(ligneZoe.text()).toContain('Hôte')
  })

  it('un renommage de soi fait dans la page (reponse du back) s’affiche sans attendre le direct', async () => {
    const b = await dansLaSalle()
    const salle = b.app.queryClient.getQueryData<{
      seq: number
      joueurs: { estMoi: boolean; pseudo: string }[]
    }>(['salle', CODE])!
    b.app.queryClient.setQueryData(['salle', CODE], {
      ...salle,
      seq: salle.seq + 1,
      joueurs: salle.joueurs.map((j) => (j.estMoi ? { ...j, pseudo: 'Léa B.' } : j)),
    })
    await avancer(0)
    expect(liste(b)).toContain('Léa B.')
  })
})

describe('la presence', () => {
  it('montre qui est en ligne : un membre sans connexion est « Hors ligne », jusqu’a ce qu’il arrive', async () => {
    const b = await dansLaSalle()
    const ligneTom = () => b.app.page.findAll('li').find((li) => li.text().includes('Tom'))!
    expect(ligneTom().text()).toContain('Hors ligne')
    // Soi-meme : jamais de pastille
    const ligneLea = b.app.page.findAll('li').find((li) => li.text().includes('Léa'))!
    expect(ligneLea.text()).not.toContain('Hors ligne')
    expect(ligneLea.text()).not.toContain('En ligne')

    // Tom ouvre la salle sur son telephone
    const tom = b.back.salles.get(CODE)!.membres.find((m) => m.pseudo === 'Tom')!
    const { SuiviSalle } = await import('./suiviSalle')
    const suiviTom = new SuiviSalle(
      CODE,
      null,
      {
        url: 'ws://test/ws',
        creerSocket: b.reseau.creerSocket,
        demanderTicket: async () =>
          (rest(b, tom.id, 'POST', '/api/v1/realtime/tickets').corps as { ticket: string }).ticket,
      },
      () => undefined,
    )
    suiviTom.demarrer()
    await avancer(0)
    expect(ligneTom().text()).not.toContain('Hors ligne')
    expect(ligneTom().text()).toContain('En ligne')

    // Sa ligne se coupe : il est hors ligne mais reste dans la salle
    b.serveur.couperJoueur(tom.id)
    await avancer(0)
    expect(ligneTom().text()).toContain('Hors ligne')
    expect(liste(b)).toContain('Tom')
    suiviTom.arreter()
  })
})

describe('une coupure', () => {
  it('montre « On te reconnecte… », relit la salle en attendant, puis reprend et efface le bandeau', async () => {
    const b = await dansLaSalle()
    b.reseau.injoignable = true
    b.serveur.couperToutes()
    await avancer(0)
    // Pas de pastilles quand on ne sait plus ; le bandeau, lui, attend que la coupure dure
    expect(liste(b)).not.toContain('Hors ligne')
    expect(b.app.page.text()).not.toContain('On te reconnecte')
    await avancer(DELAI_BANDEAU_MS)
    expect(b.app.page.text()).toContain('On te reconnecte…')

    // Pendant la coupure, Max arrive : la lecture reguliere (3 s) le voit
    arrive(b, 'Max')
    await avancer(3000)
    expect(lectures(b).length).toBeGreaterThanOrEqual(1)
    expect(liste(b)).toContain('Max')

    // Le reseau revient : reprise, bandeau efface, lecture reguliere arretee
    b.reseau.injoignable = false
    await avancer(10_000)
    expect(useSalleDirecteStore().enDirect).toBe(true)
    expect(b.app.page.text()).not.toContain('On te reconnecte')
    const avant = lectures(b).length
    await avancer(20_000)
    expect(lectures(b)).toHaveLength(avant)
  })

  it('garde la liste pendant la coupure et la remet a jour a la reprise', async () => {
    const b = await dansLaSalle()
    b.reseau.injoignable = true
    b.serveur.couperToutes()
    b.back.coupureReseau = true
    await avancer(DELAI_BANDEAU_MS)
    expect(liste(b)).toContain('Tom')
    expect(b.app.page.text()).toContain('On te reconnecte…')

    arrive(b, 'Max')
    b.reseau.injoignable = false
    b.back.coupureReseau = false
    await avancer(10_000)
    expect(liste(b)).toContain('Max')
    expect(useSalleDirecteStore().enDirect).toBe(true)
  })

  it('une coupure courte (reprise en moins de 2 secondes) ne montre jamais le bandeau', async () => {
    const b = await dansLaSalle()
    b.serveur.couperToutes()
    await avancer(0)
    expect(useSalleDirecteStore().enReconnexion).toBe(true)
    await avancer(ATTENTE_MIN_MS * 2)
    expect(useSalleDirecteStore().enDirect).toBe(true)
    expect(useSalleDirecteStore().bandeauReconnexion).toBe(false)
    expect(b.app.page.text()).not.toContain('On te reconnecte')
    // Et un minuteur oublie ne l'allume pas plus tard
    await avancer(DELAI_BANDEAU_MS * 2)
    expect(b.app.page.text()).not.toContain('On te reconnecte')
  })

  it('un retour du reseau (online) relance la connexion tout de suite, sans attendre', async () => {
    const b = await dansLaSalle()
    b.reseau.injoignable = true
    b.serveur.couperToutes()
    await avancer(0)
    b.reseau.injoignable = false
    globalThis.dispatchEvent(new Event('online'))
    await avancer(0)
    expect(useSalleDirecteStore().enDirect).toBe(true)
  })

  it('un onglet qui redevient visible verifie la connexion : coupee, il reprend sans attendre', async () => {
    const b = await dansLaSalle()
    b.reseau.injoignable = true
    b.serveur.couperToutes()
    await avancer(0)
    b.reseau.injoignable = false
    // Onglet cache : rien ne se passe ; visible : la connexion reprend
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    await avancer(0)
    expect(useSalleDirecteStore().enDirect).toBe(false)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await avancer(0)
    expect(useSalleDirecteStore().enDirect).toBe(true)
  })

  it('un arret annonce du serveur se traite comme une coupure, puis tout revient', async () => {
    const b = await dansLaSalle()
    b.serveur.arretAnnonce(2)
    await avancer(DELAI_BANDEAU_MS)
    expect(b.app.page.text()).toContain('On te reconnecte…')
    await avancer(ATTENTE_MIN_MS * 3)
    expect(useSalleDirecteStore().enDirect).toBe(true)
    expect(b.app.page.text()).not.toContain('On te reconnecte')
  })
})

describe('la partie', () => {
  it('quand l’hote lance une partie, tout le monde passe a l’ecran de jeu, avec un retour a la salle', async () => {
    const b = await dansLaSalle()
    // Lea n'est pas l'hote (Tom est arrive avant) : c'est lui qui lance
    const tom = b.back.salles.get(CODE)!.membres.find((m) => m.pseudo === 'Tom')!
    const reponse = rest(b, tom.id, 'POST', `/api/v1/salles/${CODE}/parties`, {
      jeu: 'dessine-des-mots',
    })
    expect(reponse.statut).toBe(201)
    await avancer(0)
    // L'ecran de jeu se charge a la demande (import dynamique : un vrai delai, pas une microtache)
    await vi.waitFor(() => expect(chemin(b)).toBe(`/salle/${CODE}/jeu`))
    await vi.waitFor(() => expect(b.app.page.text()).toContain('La partie commence'))
    // La connexion en direct n'est pas rendue en changeant d'ecran
    expect(b.reseau.sockets).toHaveLength(1)
    expect(useSalleDirecteStore().enDirect).toBe(true)

    const retour = b.app.page.findAll('button').find((x) => x.text() === 'Retour à la salle')!
    await retour.trigger('click')
    await vi.waitFor(() => expect(chemin(b)).toBe(`/salle/${CODE}`))
    // On revient dans la salle sans etre renvoye au jeu
    await avancer(1000)
    expect(chemin(b)).toBe(`/salle/${CODE}`)
  })

  it('arriver dans une salle ou une partie est deja la ne renvoie pas au jeu tout seul', async () => {
    minuteries()
    const back = new FauxBack()
    const lea = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, lea)
    back.ajouterSalle(CODE, ['Tom'])
    const tom = back.salles.get(CODE)!.membres[0]!.id
    back.traiter({
      methode: 'POST',
      chemin: `/api/v1/salles/${CODE}/rejoindre`,
      authorization: `Bearer ${lea}`,
      corps: null,
    })
    back.traiter({
      methode: 'POST',
      chemin: `/api/v1/salles/${CODE}/parties`,
      authorization: `Bearer ${tom}`,
      corps: { jeu: 'dessine-des-mots' },
    })
    const serveur = new FauxTempsReel(back)
    const reseau = new FauxReseau(serveur)
    const stub = creerStubFauxBack(back)
    const app = await monterApplication(stub, `/salle/${CODE}`, {
      ...fabriqueNavigateur(),
      url: 'ws://test/ws',
      creerSocket: reseau.creerSocket,
      hasard: () => 0.5,
    })
    banc = { back, serveur, reseau, stub, app, lea }
    await avancer(0)
    expect(chemin(banc)).toBe(`/salle/${CODE}`)
    expect(app.page.get('ul').text()).toContain('Tom')
  })
})

describe('quand on n’est plus dans la salle', () => {
  it('quitter rend la connexion et ramene a l’accueil, sans rien d’autre', async () => {
    const b = await dansLaSalle()
    const quitter = b.app.page.findAll('button').find((x) => x.text() === 'Quitter la salle')!
    await quitter.trigger('click')
    await avancer(0)
    const confirmer = b.app.page.findAll('button').find((x) => x.text() === 'Quitter')!
    await confirmer.trigger('click')
    await avancer(0)
    expect(chemin(b)).toBe('/')
    expect(b.reseau.dernier.fermeParLeClient).toBe(1000)
    expect(useSalleDirecteStore().actif).toBe(false)
  })

  it('quitter depuis un autre onglet : celui-ci l’apprend et revient a l’accueil', async () => {
    const b = await dansLaSalle()
    rest(b, b.lea, 'POST', `/api/v1/salles/${CODE}/quitter`)
    await avancer(0)
    expect(chemin(b)).toBe('/')
    expect(useSalleDirecteStore().actif).toBe(false)
    // Et il ne reconnecte pas derriere
    await avancer(60_000)
    expect(b.reseau.sockets).toHaveLength(1)
  })

  it('une salle fermee pendant qu’on la regarde : le panneau « introuvable », sans boucle de reconnexion', async () => {
    const b = await dansLaSalle()
    b.serveur.couperToutes()
    b.back.salles.delete(CODE)
    await avancer(5000)
    expect(chemin(b)).toBe(`/salle/${CODE}`)
    expect(b.app.page.text()).toContain('Cette salle n’existe pas')
    await avancer(60_000)
    expect(b.reseau.sockets).toHaveLength(2)
  })

  it('plus membre de la salle (le back ne te garde plus) : le panneau « tu n’es plus dans cette salle », sans boucle', async () => {
    const b = await dansLaSalle()
    b.serveur.couperToutes()
    const salle = b.back.salles.get(CODE)!
    salle.membres = salle.membres.filter((m) => m.id !== b.lea)
    await avancer(5000)
    expect(b.app.page.text()).toContain('Tu n’es plus dans cette salle.')
    await avancer(60_000)
    expect(b.reseau.sockets).toHaveLength(2)
    expect(useSalleDirecteStore().actif).toBe(false)
  })

  it('le back ne reconnait plus le joueur (ticket refuse) : on ne boucle pas, la session se termine comme partout', async () => {
    const b = await dansLaSalle()
    b.serveur.couperToutes()
    b.back.oublier(b.lea)
    await avancer(5000)
    expect(b.app.router.currentRoute.value.name).toBe('pseudo')
    await avancer(60_000)
    expect(b.reseau.sockets).toHaveLength(1)
  })
})

describe('un direct qui s’arrete pour de bon', () => {
  it('une page trop ancienne (version refusee) : le dit, avec « Recharger la page »', async () => {
    minuteries()
    const back = new FauxBack()
    const lea = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, lea)
    back.ajouterSalle(CODE, ['Tom'])
    back.traiter({
      methode: 'POST',
      chemin: `/api/v1/salles/${CODE}/rejoindre`,
      authorization: `Bearer ${lea}`,
      corps: null,
    })
    const serveur = new FauxTempsReel(back)
    serveur.fermerProchainHelloAvec = 4002
    const reseau = new FauxReseau(serveur)
    const stub = creerStubFauxBack(back)
    const app = await monterApplication(stub, `/salle/${CODE}`, {
      ...fabriqueNavigateur(),
      url: 'ws://test/ws',
      creerSocket: reseau.creerSocket,
      hasard: () => 0.5,
    })
    banc = { back, serveur, reseau, stub, app, lea }
    await avancer(0)
    expect(app.page.text()).toContain(
      'Cette page est trop ancienne pour suivre la salle en direct.',
    )
    expect(app.page.findAll('button').some((x) => x.text() === 'Recharger la page')).toBe(true)
    // Rien ne boucle
    await avancer(60_000)
    expect(reseau.sockets).toHaveLength(1)
  })

  it('trop d’onglets (4003) : un message clair et « Réessayer » ; la lecture reguliere continue', async () => {
    minuteries()
    const back = new FauxBack()
    const lea = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, lea)
    back.ajouterSalle(CODE, ['Tom'])
    back.traiter({
      methode: 'POST',
      chemin: `/api/v1/salles/${CODE}/rejoindre`,
      authorization: `Bearer ${lea}`,
      corps: null,
    })
    const serveur = new FauxTempsReel(back)
    serveur.fermerProchainHelloAvec = 4003
    const reseau = new FauxReseau(serveur)
    const stub = creerStubFauxBack(back)
    const app = await monterApplication(stub, `/salle/${CODE}`, {
      ...fabriqueNavigateur(),
      url: 'ws://test/ws',
      creerSocket: reseau.creerSocket,
      hasard: () => 0.5,
    })
    banc = { back, serveur, reseau, stub, app, lea }
    await avancer(0)
    expect(app.page.text()).toContain(
      'Tu as trop d’onglets ouverts. Ferme les autres, puis réessaie.',
    )
    expect(app.page.text()).not.toContain('On te reconnecte')

    // La lecture reguliere prend le relais : une arrivee se voit quand meme
    arrive(banc, 'Max')
    await avancer(3000)
    expect(liste(banc)).toContain('Max')

    const reessayer = app.page.findAll('button').find((x) => x.text() === 'Réessayer')!
    await reessayer.trigger('click')
    await avancer(0)
    expect(useSalleDirecteStore().enDirect).toBe(true)
    expect(app.page.text()).not.toContain('Tu as trop d’onglets')
  })
})

describe('sans temps reel', () => {
  it('la salle se lit toujours toutes les 3 secondes, sans bandeau ni pastille', async () => {
    minuteries()
    const back = new FauxBack()
    const lea = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, lea)
    back.ajouterSalle(CODE, ['Tom'])
    back.traiter({
      methode: 'POST',
      chemin: `/api/v1/salles/${CODE}/rejoindre`,
      authorization: `Bearer ${lea}`,
      corps: null,
    })
    const stub = creerStubFauxBack(back)
    const app = await monterApplication(stub, `/salle/${CODE}`)
    banc = {
      back,
      serveur: new FauxTempsReel(back),
      reseau: new FauxReseau(new FauxTempsReel(back)),
      stub,
      app,
      lea,
    }
    await avancer(0)
    expect(useSalleDirecteStore().actif).toBe(false)
    arrive(banc, 'Max')
    await avancer(3000)
    expect(liste(banc)).toContain('Max')
    expect(app.page.text()).not.toContain('On te reconnecte')
    expect(app.page.text()).not.toContain('Hors ligne')
  })
})
