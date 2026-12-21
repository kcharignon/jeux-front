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
  const PARTIES = `/api/v1/salles/${CODE}/parties`
  const JEU = { jeu: 'dessine-des-mots' }
  const bouton = (b: Banc, texte: string) =>
    b.app.page.findAll('button').find((x) => x.text() === texte)

  /** Lea est l'hote (premiere arrivee), avec Tom : une partie peut se lancer. */
  async function hoteAvecTom(): Promise<Banc> {
    const b = await dansLaSalle([])
    arrive(b, 'Tom')
    await avancer(0)
    return b
  }
  const tomDe = (b: Banc) => b.back.salles.get(CODE)!.membres.find((m) => m.pseudo === 'Tom')!.id

  async function attendreChemin(b: Banc, attendu: string) {
    // L'ecran de jeu se charge a la demande de la page : un vrai delai, pas une microtache
    await vi.waitFor(() => expect(chemin(b)).toBe(attendu))
  }

  it('quand l’hote lance une partie, tout le monde passe a l’ecran de jeu, avec un retour a la salle', async () => {
    const b = await dansLaSalle()
    // Lea n'est pas l'hote (Tom est arrive avant) : c'est lui qui lance
    expect(rest(b, tomDe(b), 'POST', PARTIES, JEU).statut).toBe(201)
    await avancer(0)
    await attendreChemin(b, `/salle/${CODE}/jeu`)
    expect(b.app.page.get('h1').text()).toBe('Tom choisit un mot…')
    // La connexion en direct n'est pas rendue en changeant d'ecran
    expect(b.reseau.sockets).toHaveLength(1)
    expect(useSalleDirecteStore().enDirect).toBe(true)

    await bouton(b, 'Retour à la salle')!.trigger('click')
    await attendreChemin(b, `/salle/${CODE}`)
    // On revient dans la salle sans etre renvoye au jeu : « Retour dans la partie » est un choix
    await avancer(1000)
    expect(chemin(b)).toBe(`/salle/${CODE}`)
    expect(b.app.page.text()).toContain('Une partie de Dessine des mots est en cours.')
    expect(bouton(b, 'Lancer Dessine des mots')).toBeUndefined()
    await bouton(b, 'Retour dans la partie')!.trigger('click')
    await attendreChemin(b, `/salle/${CODE}/jeu`)
    expect(b.reseau.sockets).toHaveLength(1)
    // Aller-retours salle / jeu : un seul ticket, un seul catalogue lu, aucune relecture de la salle
    expect(b.stub.appels.filter((a) => a === 'GET /api/v1/jeux')).toHaveLength(1)
    expect(b.stub.appels.filter((a) => a === 'POST /api/v1/realtime/tickets')).toHaveLength(1)
    expect(lectures(b)).toHaveLength(0)
  })

  it('arriver dans une salle ou une partie est deja la (lien, retard) amene a l’ecran de jeu', async () => {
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
    back.traiter({ methode: 'POST', chemin: PARTIES, authorization: `Bearer ${tom}`, corps: JEU })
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
    await attendreChemin(banc, `/salle/${CODE}/jeu`)
    expect(app.page.get('h1').text()).toBe('Tom choisit un mot…')
    // Un seul historique : « retour » du navigateur ne ramene pas a une salle qui renverrait au jeu
    expect(app.router.options.history.state.back).not.toBe(`/salle/${CODE}`)
  })

  it('recharger la page en pleine partie ramene a l’ecran de jeu ; sur un jeu fini, a la salle', async () => {
    const b = await hoteAvecTom()
    rest(b, b.lea, 'POST', PARTIES, JEU)
    await avancer(0)
    await attendreChemin(b, `/salle/${CODE}/jeu`)
    b.app.demonter()
    banc = null
    // Page rechargee sur l'adresse du jeu : meme ecran, rien d'autre
    const serveur = new FauxTempsReel(b.back)
    const reseau = new FauxReseau(serveur)
    const app = await monterApplication(creerStubFauxBack(b.back), `/salle/${CODE}/jeu`, {
      ...fabriqueNavigateur(),
      url: 'ws://test/ws',
      creerSocket: reseau.creerSocket,
      hasard: () => 0.5,
    })
    banc = { ...b, serveur, reseau, app }
    await avancer(0)
    await attendreChemin(banc, `/salle/${CODE}/jeu`)
    expect(app.page.get('h1').text()).toBe('Choisis un mot à dessiner.')
    // La partie finit pendant qu'on est la : « La partie est finie », sans quitter l'ecran
    b.back.terminerPartie(CODE)
    await avancer(0)
    expect(app.page.get('h1').text()).toBe('La partie est finie.')
    // Page rechargee sur le jeu fini : la partie n'existe plus, retour a la salle
    app.demonter()
    banc = null
    const serveur2 = new FauxTempsReel(b.back)
    const reseau2 = new FauxReseau(serveur2)
    const app2 = await monterApplication(creerStubFauxBack(b.back), `/salle/${CODE}/jeu`, {
      ...fabriqueNavigateur(),
      url: 'ws://test/ws',
      creerSocket: reseau2.creerSocket,
      hasard: () => 0.5,
    })
    banc = { ...b, serveur: serveur2, reseau: reseau2, app: app2 }
    await avancer(0)
    await attendreChemin(banc, `/salle/${CODE}`)
  })

  it('l’hote voit « Lancer Dessine des mots » : actif a deux joueurs, il lance, tout le monde passe au jeu', async () => {
    const b = await hoteAvecTom()
    const lancer = bouton(b, 'Lancer Dessine des mots')!
    expect(lancer.attributes('disabled')).toBeUndefined()
    expect(b.app.page.text()).toContain('De 2 à 8 joueurs')
    // Un seul bouton principal : « Inviter » devient secondaire quand on peut lancer
    expect(lancer.classes()).toContain('bg-primaire')
    expect(bouton(b, 'Inviter')!.classes()).not.toContain('bg-primaire')
    await lancer.trigger('click')
    await avancer(0)
    expect(b.back.salles.get(CODE)!.partie).not.toBeNull()
    expect(b.back.journal.filter((a) => a === `POST ${PARTIES}`)).toHaveLength(1)
    await attendreChemin(b, `/salle/${CODE}/jeu`)
  })

  it('seul dans la salle, l’hote ne peut pas lancer et on lui dit pourquoi', async () => {
    const b = await dansLaSalle([])
    const lancer = bouton(b, 'Lancer Dessine des mots')!
    expect(lancer.attributes('disabled')).toBeDefined()
    expect(b.app.page.text()).toContain('Il faut au moins 2 joueurs.')
    expect(lancer.attributes('aria-describedby')).toBe('explication-dessine-des-mots')
    // « Inviter » est alors l'action principale
    expect(bouton(b, 'Inviter')!.classes()).toContain('bg-primaire')
    // Un autre arrive : le bouton s'allume sans rien recharger
    arrive(b, 'Tom')
    await avancer(0)
    expect(bouton(b, 'Lancer Dessine des mots')!.attributes('disabled')).toBeUndefined()
    expect(b.app.page.text()).not.toContain('Il faut au moins 2 joueurs.')
  })

  it('un joueur qui n’est pas l’hote voit « L’hôte va lancer la partie » et aucun bouton de lancement', async () => {
    const b = await dansLaSalle()
    expect(b.app.page.text()).toContain('Dessine des mots')
    expect(b.app.page.text()).toContain('L’hôte va lancer la partie.')
    expect(bouton(b, 'Lancer Dessine des mots')).toBeUndefined()
  })

  it('un lancement refuse par le back dit pourquoi, avec « Réessayer », et la salle ne bouge pas', async () => {
    const b = await hoteAvecTom()
    b.back.reponsesUneFois.push({
      cle: `POST ${PARTIES}`,
      reponse: { statut: 403, corps: { error: { message: 'PAS_HOTE' } } },
    })
    await bouton(b, 'Lancer Dessine des mots')!.trigger('click')
    await avancer(0)
    expect(b.app.page.text()).toContain('Seul l’hôte peut faire ça.')
    expect(chemin(b)).toBe(`/salle/${CODE}`)
    // « Réessayer » relance : cette fois le back accepte
    await bouton(b, 'Réessayer')!.trigger('click')
    await avancer(0)
    await attendreChemin(b, `/salle/${CODE}/jeu`)
  })

  it('la partie finie : « Rejouer » relance le meme jeu pour l’hote ; « Retour a la salle » ramene a la salle', async () => {
    const b = await hoteAvecTom()
    rest(b, b.lea, 'POST', PARTIES, JEU)
    await avancer(0)
    await attendreChemin(b, `/salle/${CODE}/jeu`)
    b.back.terminerPartie(CODE)
    await avancer(0)
    expect(b.app.page.get('h1').text()).toBe('La partie est finie.')
    expect(chemin(b)).toBe(`/salle/${CODE}/jeu`)

    await bouton(b, 'Rejouer')!.trigger('click')
    await avancer(0)
    expect(b.stub.corps.filter((c) => c !== null).at(-1)).toEqual(JEU)
    expect(b.app.page.get('h1').text()).toBe('Choisis un mot à dessiner.')
    expect(b.back.journal.filter((a) => a === `POST ${PARTIES}`)).toHaveLength(2)

    // Elle finit encore : cette fois on retourne a la salle, qui est libre
    b.back.terminerPartie(CODE)
    await avancer(0)
    await bouton(b, 'Retour à la salle')!.trigger('click')
    await attendreChemin(b, `/salle/${CODE}`)
    expect(bouton(b, 'Lancer Dessine des mots')).toBeDefined()
    expect(b.app.page.text()).not.toContain('est en cours')
  })

  it('la partie finie : un joueur qui n’est pas l’hote ne peut que retourner a la salle', async () => {
    const b = await dansLaSalle()
    rest(b, tomDe(b), 'POST', PARTIES, JEU)
    await avancer(0)
    await attendreChemin(b, `/salle/${CODE}/jeu`)
    b.back.terminerPartie(CODE)
    await avancer(0)
    expect(b.app.page.get('h1').text()).toBe('La partie est finie.')
    expect(b.app.page.text()).toContain('L’hôte peut relancer une partie.')
    expect(bouton(b, 'Rejouer')).toBeUndefined()
    // Le seul bouton est le principal
    expect(bouton(b, 'Retour à la salle')!.classes()).toContain('bg-primaire')
    await bouton(b, 'Retour à la salle')!.trigger('click')
    await attendreChemin(b, `/salle/${CODE}`)
  })

  it('« Rejouer » est grise, avec la raison, quand il ne reste pas assez de joueurs', async () => {
    const b = await hoteAvecTom()
    rest(b, b.lea, 'POST', PARTIES, JEU)
    await avancer(0)
    await attendreChemin(b, `/salle/${CODE}/jeu`)
    rest(b, tomDe(b), 'POST', `/api/v1/salles/${CODE}/quitter`)
    b.back.terminerPartie(CODE)
    await avancer(0)
    expect(b.app.page.get('h1').text()).toBe('La partie est finie.')
    expect(bouton(b, 'Rejouer')!.attributes('disabled')).toBeDefined()
    expect(b.app.page.text()).toContain('Il faut au moins 2 joueurs.')
    expect(bouton(b, 'Retour à la salle')!.classes()).toContain('bg-primaire')
  })

  it('un message de partie qu’on ne suit pas, ou illisible, est ignore : rien ne bouge, rien ne casse', async () => {
    const b = await dansLaSalle()
    const avant = b.app.page.text()
    const socket = b.reseau.sockets[0]!.connexion
    const partieId = '0193f8a0-0000-7000-8000-000000000042'
    // Un instantane valide d'une partie qu'on ne suit pas...
    socket.envoyer(
      JSON.stringify({
        v: 1,
        type: 'game.dessin',
        payload: { partieId, depuis: 0, actions: [{ op: 'annuler' }] },
      }),
    )
    // ... et des messages de partie invalides
    for (const type of ['game.snapshot', 'game.event', 'game.dessin'])
      socket.envoyer(JSON.stringify({ v: 1, type, seq: 1, payload: {} }))
    await avancer(0)
    expect(b.app.page.text()).toBe(avant)
    expect(useSalleDirecteStore().enDirect).toBe(true)
    expect(useSalleDirecteStore().partie).toBeNull()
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
