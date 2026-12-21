import { afterEach, describe, expect, it, vi } from 'vitest'

import { trait } from '../../../tests/dessin'

import { FauxBack } from '../../../tests/faux-back'
import { FauxTempsReel } from '../../../tests/faux-temps-reel'
import { FauxReseau } from '../../../tests/faux-websocket'
import { raisons, schemaContrat, schemaTempsReel } from '../../../tests/schemas'
import { SuiviSalle } from './suiviSalle'

// Les FAUX serveurs du front (REST et temps reel) rendent ce que dit le contrat figé : sans cela, tout le reste des tests
// prouverait seulement que le front s'accorde avec ses propres inventions.

const CODE = 'K7M2QX'
afterEach(() => vi.useRealTimers())

const appel = (
  back: FauxBack,
  uuid: string | null,
  methode: string,
  chemin: string,
  corps: unknown = null,
) =>
  back.traiter({ methode, chemin, authorization: uuid === null ? null : `Bearer ${uuid}`, corps })

function conforme(nom: string, corps: unknown) {
  const valider = schemaContrat(nom)
  // Le refus dit pourquoi : « null » veut dire « conforme »
  expect(valider(corps) ? null : `${nom} : ${raisons(valider)}`).toBeNull()
}

describe('le faux back REST suit le contrat', () => {
  it('rend des salles, des joueurs, des tickets et des jeux conformes, et des erreurs au bon format', () => {
    const back = new FauxBack()
    const lea = back.ajouterJoueur('Léa')
    const tom = back.ajouterJoueur('Tom')

    const creee = appel(back, lea, 'POST', '/api/v1/salles')
    expect(creee.statut).toBe(201)
    conforme('Salle', creee.corps)
    const code = (creee.corps as { code: string }).code

    const rejointe = appel(back, tom, 'POST', `/api/v1/salles/${code}/rejoindre`)
    conforme('Salle', rejointe.corps)
    conforme('Salle', appel(back, lea, 'GET', `/api/v1/salles/${code}`).corps)
    conforme('Moi', appel(back, tom, 'GET', '/api/v1/moi').corps)
    conforme('Moi', appel(back, tom, 'PUT', '/api/v1/moi/pseudo', { pseudo: 'Thomas' }).corps)

    const ticket = appel(back, lea, 'POST', '/api/v1/realtime/tickets')
    expect(ticket.statut).toBe(201)
    conforme('TicketRealtime', ticket.corps)

    const jeux = appel(back, lea, 'GET', '/api/v1/jeux')
    expect(jeux.statut).toBe(200)
    const liste = jeux.corps as { member: unknown[]; totalItems: number }
    expect(liste.totalItems).toBe(liste.member.length)
    for (const jeu of liste.member) conforme('Jeu', jeu)

    const lancee = appel(back, lea, 'POST', `/api/v1/salles/${code}/parties`, {
      jeu: 'dessine-des-mots',
    })
    expect(lancee.statut).toBe(201)
    expect(lancee.entetes?.Location).toBe(`/api/v1/salles/${code}`)
    conforme('Salle', lancee.corps)
    expect((lancee.corps as { partie: unknown }).partie).not.toBeNull()
    conforme('PartieEnCours', (lancee.corps as { partie: unknown }).partie)
  })

  it('refuse un lancement de partie comme le contrat le dit, et rend toujours { error: { message } }', () => {
    const back = new FauxBack()
    const lea = back.ajouterJoueur('Léa')
    const tom = back.ajouterJoueur('Tom')
    const autre = back.ajouterJoueur('Eva')
    back.ajouterSalle(CODE, [])
    appel(back, lea, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    const parties = `/api/v1/salles/${CODE}/parties`

    const cas: [string, ReturnType<typeof appel>, number, string][] = [
      [
        'salle inconnue',
        appel(back, lea, 'POST', '/api/v1/salles/P4R8TN/parties', { jeu: 'dessine-des-mots' }),
        404,
        'SALLE_INTROUVABLE',
      ],
      [
        'pas dans la salle',
        appel(back, autre, 'POST', parties, { jeu: 'dessine-des-mots' }),
        403,
        'PAS_DANS_LA_SALLE',
      ],
      ['corps manquant', appel(back, lea, 'POST', parties), 400, 'REQUETE_INVALIDE'],
      ['jeu inconnu', appel(back, lea, 'POST', parties, { jeu: 'poker' }), 404, 'JEU_INCONNU'],
      [
        'trop peu de joueurs',
        appel(back, lea, 'POST', parties, { jeu: 'dessine-des-mots' }),
        422,
        'NOMBRE_DE_JOUEURS_INVALIDE',
      ],
    ]
    appel(back, tom, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    cas.push([
      'pas l’hote',
      appel(back, tom, 'POST', parties, { jeu: 'dessine-des-mots' }),
      403,
      'PAS_HOTE',
    ])
    expect(appel(back, lea, 'POST', parties, { jeu: 'dessine-des-mots' }).statut).toBe(201)
    cas.push([
      'deja en cours',
      appel(back, lea, 'POST', parties, { jeu: 'dessine-des-mots' }),
      409,
      'PARTIE_EN_COURS',
    ])

    for (const [nom, reponse, statut, code] of cas) {
      expect({ nom, statut: reponse.statut, corps: reponse.corps }).toEqual({
        nom,
        statut,
        corps: { error: { message: code } },
      })
      conforme('Erreur', reponse.corps)
    }
  })

  it('un ticket demande sans uuid connu est refuse, et un ticket ne sert qu’une fois', () => {
    const back = new FauxBack()
    const refus = appel(back, null, 'POST', '/api/v1/realtime/tickets')
    expect(refus.statut).toBe(401)
    expect(refus.corps).toEqual({ error: { message: 'NON_AUTHENTIFIE' } })

    const lea = back.ajouterJoueur('Léa')
    const { ticket } = appel(back, lea, 'POST', '/api/v1/realtime/tickets').corps as {
      ticket: string
    }
    expect(back.consommerTicket(ticket)).toBe(lea)
    expect(back.consommerTicket(ticket)).toBeNull()
    expect(back.consommerTicket('inconnu')).toBeNull()
  })
})

describe('le faux serveur temps reel suit le protocole', () => {
  it('chaque message qu’il envoie, et chaque message que le client lui envoie, est valide pour son schema', async () => {
    vi.useFakeTimers()
    const back = new FauxBack()
    const lea = back.ajouterJoueur('Léa')
    back.ajouterSalle(CODE, [])
    appel(back, lea, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    const serveur = new FauxTempsReel(back)
    const reseau = new FauxReseau(serveur)
    const suivi = new SuiviSalle(
      CODE,
      null,
      {
        url: 'ws://test/ws',
        creerSocket: reseau.creerSocket,
        demanderTicket: async () =>
          (appel(back, lea, 'POST', '/api/v1/realtime/tickets').corps as { ticket: string }).ticket,
        hasard: () => 0.5,
      },
      () => undefined,
    )
    suivi.demarrer()
    await vi.advanceTimersByTimeAsync(0)

    // Une soiree : une arrivee, un renommage, un depart, une coupure, une reprise, une partie lancee puis finie, un ping
    const tom = back.ajouterJoueur('Tom')
    appel(back, tom, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    appel(back, tom, 'PUT', '/api/v1/moi/pseudo', { pseudo: 'Thomas' })
    const eva = back.ajouterJoueur('Eva')
    appel(back, eva, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    appel(back, eva, 'POST', `/api/v1/salles/${CODE}/quitter`)
    serveur.couperToutes()
    appel(back, tom, 'POST', `/api/v1/salles/${CODE}/quitter`)
    await vi.advanceTimersByTimeAsync(2000)
    const zoe = back.ajouterJoueur('Zoé')
    appel(back, zoe, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    appel(back, lea, 'POST', `/api/v1/salles/${CODE}/parties`, { jeu: 'dessine-des-mots' })
    back.terminerPartie(CODE)
    await vi.advanceTimersByTimeAsync(30_000)
    // Un instantane aussi (journal trop court)
    serveur.journalMax = 1
    serveur.couperToutes()
    await vi.advanceTimersByTimeAsync(2000)

    const types = new Set(serveur.envoyes.map((m) => m.type))
    for (const attendu of [
      'welcome',
      'room.event',
      'room.presence',
      'ack',
      'room.snapshot',
      'pong',
    ])
      expect([...types]).toContain(attendu)
    for (const message of serveur.envoyes) {
      const valider = schemaTempsReel(message.type)
      expect(valider(message) ? null : `${message.type} : ${raisons(valider)}`).toBeNull()
    }
    for (const { message } of serveur.recus) {
      const valider = schemaTempsReel(message.type)
      expect(valider(message) ? null : `${message.type} : ${raisons(valider)}`).toBeNull()
    }
    // Et le client suit : la salle qu'il montre est celle du faux back
    expect(suivi.etat.salle).toEqual(back.vuePour(back.salles.get(CODE)!, lea))
    suivi.arreter()
    serveur.arreter()
  })

  it('refuse une erreur de protocole comme le contrat : message illisible, salle inconnue, pas membre', async () => {
    vi.useFakeTimers()
    const back = new FauxBack()
    const lea = back.ajouterJoueur('Léa')
    const intrus = back.ajouterJoueur('Eva')
    back.ajouterSalle(CODE, [])
    appel(back, lea, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    const serveur = new FauxTempsReel(back)
    const reseau = new FauxReseau(serveur)
    const fabrique = (uuid: string, code: string) =>
      new SuiviSalle(
        code,
        null,
        {
          url: 'ws://test/ws',
          creerSocket: reseau.creerSocket,
          demanderTicket: async () =>
            (appel(back, uuid, 'POST', '/api/v1/realtime/tickets').corps as { ticket: string })
              .ticket,
        },
        () => undefined,
      )
    const dehors = fabrique(intrus, CODE)
    const inconnue = fabrique(lea, 'P4R8TN')
    dehors.demarrer()
    inconnue.demarrer()
    await vi.advanceTimersByTimeAsync(0)
    expect(dehors.etat.perte).toBe('PAS_DANS_LA_SALLE')
    expect(inconnue.etat.perte).toBe('SALLE_INTROUVABLE')
    const erreurs = serveur.envoyes.filter((m) => m.type === 'error')
    expect(erreurs.map((m) => (m.payload as { code: string }).code).sort()).toEqual([
      'PAS_DANS_LA_SALLE',
      'SALLE_INTROUVABLE',
    ])
    for (const message of erreurs) {
      const valider = schemaTempsReel('error')
      expect(valider(message) ? null : raisons(valider)).toBeNull()
    }
    dehors.arreter()
    inconnue.arreter()
    serveur.arreter()
  })
})

describe('le faux moteur de « Dessine des mots » suit le protocole', () => {
  it('chaque message de partie qu’il envoie, et que le client lui envoie, est valide pour son schema (toutes les phases, tous les roles)', async () => {
    vi.useFakeTimers()
    const back = new FauxBack()
    const tom = back.ajouterJoueur('Tom')
    const lea = back.ajouterJoueur('Léa')
    back.ajouterSalle(CODE, [])
    appel(back, tom, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    appel(back, lea, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    const serveur = new FauxTempsReel(back)
    const reseau = new FauxReseau(serveur)
    const suivi = new SuiviSalle(
      CODE,
      null,
      {
        url: 'ws://test/ws',
        creerSocket: reseau.creerSocket,
        demanderTicket: async () =>
          (appel(back, lea, 'POST', '/api/v1/realtime/tickets').corps as { ticket: string }).ticket,
        hasard: () => 0.5,
      },
      () => undefined,
    )
    suivi.demarrer()
    await vi.advanceTimersByTimeAsync(0)
    const lancee = appel(back, tom, 'POST', `/api/v1/salles/${CODE}/parties`, {
      jeu: 'dessine-des-mots',
    })
    const id = (lancee.corps as { partie: { id: string } }).partie.id
    suivi.suivrePartie(id)
    await vi.advanceTimersByTimeAsync(0)

    // Un tour entier : choix, dessin, tentatives, revelation ; puis le tour de Lea ; puis la fin
    expect(serveur.jouer(tom, id, 'choisir_mot', { mot: 'jet-ski' })).toBeNull()
    expect(serveur.jouer(tom, id, 'dessiner', trait([[10, 10]], { id: 1 }))).toBeNull()
    expect(serveur.jouer(tom, id, 'deviner', { texte: 'x' })).toBe('PAS_DEVINEUR')
    expect(suivi.deviner('bateau')).toBe(true)
    expect(suivi.deviner('JET ski')).toBe(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(suivi.deviner('encore')).toBe(true)
    await vi.advanceTimersByTimeAsync(0)
    serveur.avancerPartie(id)
    serveur.avancerPartie(id)
    suivi.choisirMot('guitare')
    await vi.advanceTimersByTimeAsync(0)
    suivi.dessiner(trait([[1, 1]], { id: 1 }))
    await vi.advanceTimersByTimeAsync(500)
    // La ligne se coupe puis revient : la reprise rend le dessin deja fait (game.dessin)
    serveur.couperToutes()
    await vi.advanceTimersByTimeAsync(3000)
    // Un retardataire est spectateur
    const eva = back.ajouterMembre(CODE, 'Eva')
    expect(serveur.jouer(eva, id, 'deviner', { texte: 'x' })).toBe('PAS_DEVINEUR')
    for (let i = 0; i < 3; i++) serveur.avancerPartie(id)
    expect(serveur.jouer(tom, id, 'deviner', { texte: 'x' })).toBe('PARTIE_TERMINEE')
    serveur.terminerPartie(id)
    // Apres la fin : une action est refusee
    expect(serveur.jouer(tom, id, 'deviner', { texte: 'x' })).toBe('PARTIE_INTROUVABLE')
    await vi.advanceTimersByTimeAsync(0)

    const types = new Set(serveur.envoyes.map((m) => m.type))
    for (const attendu of ['game.snapshot', 'game.dessin', 'game.event', 'ack'])
      expect([...types]).toContain(attendu)
    const phases = new Set(
      serveur.envoyes
        .filter((m) => m.type === 'game.snapshot')
        .map((m) => (m.payload as { vue: { phase: string } }).vue.phase),
    )
    expect([...phases].sort()).toEqual(['choix', 'dessin', 'fin', 'revelation'])
    const noms = new Set(
      serveur.envoyes
        .filter((m) => m.type === 'game.event')
        .map((m) => (m.payload as { nom: string }).nom),
    )
    expect([...noms].sort()).toEqual(['dessin.action', 'joueur.a_trouve', 'tentative.resultat'])
    for (const message of [...serveur.envoyes, ...serveur.recus.map((m) => m.message)]) {
      const valider = schemaTempsReel(message.type)
      expect(valider(message) ? null : `${message.type} : ${raisons(valider)}`).toBeNull()
    }
    suivi.arreter()
    serveur.arreter()
  })

  it('refuse comme le protocole : partie inconnue, pas membre, message mal forme', async () => {
    vi.useFakeTimers()
    const back = new FauxBack()
    const tom = back.ajouterJoueur('Tom')
    const lea = back.ajouterJoueur('Léa')
    const intrus = back.ajouterJoueur('Eva')
    back.ajouterSalle(CODE, [])
    appel(back, tom, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    appel(back, lea, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
    const id = (
      appel(back, tom, 'POST', `/api/v1/salles/${CODE}/parties`, { jeu: 'dessine-des-mots' })
        .corps as { partie: { id: string } }
    ).partie.id
    const serveur = new FauxTempsReel(back)
    expect(serveur.jouer(intrus, id, 'deviner', { texte: 'x' })).toBe('PARTIE_INTROUVABLE')
    expect(
      serveur.jouer(tom, '0193f8a0-0000-7000-8000-00000000ffff', 'deviner', { texte: 'x' }),
    ).toBe('PARTIE_INTROUVABLE')
    expect(serveur.jouer(tom, 'pas-un-uuid', 'deviner', { texte: 'x' })).toBe('REQUETE_INVALIDE')
    expect(serveur.jouer(tom, id, 'tricher', {})).toBe('REQUETE_INVALIDE')
    expect(serveur.jouer(lea, id, 'deviner', { texte: '' })).toBe('REQUETE_INVALIDE')
    expect(serveur.jouer(tom, id, 'choisir_mot', { mot: 'inconnu' })).toBe('ACTION_ILLEGALE')
    expect(serveur.jouer(lea, id, 'choisir_mot', { mot: 'jet-ski' })).toBe('ACTION_ILLEGALE')
    expect(serveur.jouer(lea, id, 'deviner', { texte: 'jet-ski' })).toBe('ACTION_ILLEGALE')
    serveur.arreter()
  })
})
