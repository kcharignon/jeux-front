import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FauxBack } from '../../../tests/faux-back'
import { FauxTempsReel } from '../../../tests/faux-temps-reel'
import { FauxReseau } from '../../../tests/faux-websocket'
import { ErreurApi } from '../../api/erreurs'
import {
  ALEA_ATTENTE,
  ATTENTE_MAX_MS,
  ATTENTE_MIN_MS,
  ATTENTE_TROP_DE_REQUETES_MS,
  ClientTempsReel,
  DELAI_ACCUEIL_MS,
  DELAI_PONG_MS,
  type EtatClient,
  type RaisonAbandon,
  type SocketLike,
} from './client'
import { messageRejoindre, type Accueil, type MessageServeur } from './protocole'

// Le client sans salle : connexion, ticket, hello, welcome, battement de coeur, reconnexion. Un faux serveur en memoire (qui
// emet de vrais tickets du faux back) lui repond ; les delais sont ceux de setTimeout, avances a la main.

interface Banc {
  back: FauxBack
  uuid: string
  serveur: FauxTempsReel
  reseau: FauxReseau
  client: ClientTempsReel
  etats: [EtatClient, RaisonAbandon | null][]
  messages: MessageServeur[]
  connexions: Accueil[]
  tickets: string[]
}

function monter(
  options: {
    hasard?: () => number
    ticket?: () => Promise<string>
    creerSocket?: (url: string) => SocketLike
  } = {},
): Banc {
  const back = new FauxBack()
  const uuid = back.ajouterJoueur('Léa')
  const serveur = new FauxTempsReel(back)
  const reseau = new FauxReseau(serveur)
  const banc = {
    back,
    uuid,
    serveur,
    reseau,
    etats: [],
    messages: [],
    connexions: [],
    tickets: [],
  } as unknown as Banc
  const demanderTicket =
    options.ticket ??
    (async () => {
      const reponse = back.traiter({
        methode: 'POST',
        chemin: '/api/v1/realtime/tickets',
        authorization: `Bearer ${uuid}`,
        corps: null,
      })
      const ticket = (reponse.corps as { ticket: string }).ticket
      banc.tickets.push(ticket)
      return ticket
    })
  banc.client = new ClientTempsReel({
    url: 'ws://test/ws',
    creerSocket: options.creerSocket ?? reseau.creerSocket,
    demanderTicket,
    // 0,5 : aucune gigue, les delais sont exacts.
    hasard: options.hasard ?? (() => 0.5),
    ecouteur: {
      surEtat: (etat, raison) => banc.etats.push([etat, raison]),
      surConnecte: (accueil) => banc.connexions.push(accueil),
      surMessage: (message) => banc.messages.push(message),
    },
  })
  return banc
}

/** Une connexion que le test pilote a la main (sans serveur) : on voit ce qui part, on fait arriver ce qu'on veut. */
function socketManuel() {
  const socket = {
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    envoyes: [] as string[],
    send(donnees: string) {
      this.envoyes.push(donnees)
    },
    close: () => undefined,
    recevoir(message: unknown) {
      this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }))
    },
  } as SocketLike & { envoyes: string[]; recevoir(message: unknown): void }
  return socket
}

const avancer = (ms: number) => vi.advanceTimersByTimeAsync(ms)
/** Laisse passer les microtaches (ticket, ouverture, messages). */
const laisser = () => vi.advanceTimersByTimeAsync(0)
const nomsEtats = (banc: Banc) => banc.etats.map(([etat]) => etat)

let banc: Banc
beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  banc?.client.arreter()
  banc?.serveur.arreter()
  vi.useRealTimers()
})

describe('ClientTempsReel : la connexion', () => {
  it('demande un ticket, ouvre la connexion, dit hello avec ce ticket puis attend welcome', async () => {
    banc = monter()
    banc.client.demarrer()
    expect(banc.client.etat).toBe('connexion')
    await laisser()

    expect(banc.reseau.sockets).toHaveLength(1)
    expect(banc.reseau.dernier.url).toBe('ws://test/ws')
    // hello est le PREMIER message, avec le ticket (43 caracteres), et rien d'autre dans le message
    const premier = banc.reseau.dernier.envoyes[0]
    expect(premier).toEqual({ v: 1, type: 'hello', payload: { ticket: banc.tickets[0] } })
    expect(banc.tickets[0]).toHaveLength(43)
    expect(banc.client.etat).toBe('connecte')
    expect(banc.connexions).toHaveLength(1)
    expect(banc.connexions[0]).toMatchObject({
      version: 1,
      pingSecondes: 25,
      silenceMaxSecondes: 60,
    })
    expect(nomsEtats(banc)).toEqual(['connexion', 'connecte'])
  })

  it('ne dit rien avant que la connexion soit ouverte, et ne demarre pas deux fois', async () => {
    banc = monter()
    banc.client.demarrer()
    banc.client.demarrer()
    await laisser()
    expect(banc.tickets).toHaveLength(1)
    expect(banc.reseau.sockets).toHaveLength(1)
    banc.client.demarrer()
    expect(banc.reseau.sockets).toHaveLength(1)
  })

  it('envoie un message seulement quand la connexion est ouverte', async () => {
    banc = monter()
    expect(banc.client.envoyer(messageRejoindre('x', 'K7M2QX'))).toBe(false)
    banc.client.demarrer()
    expect(banc.client.envoyer(messageRejoindre('x', 'K7M2QX'))).toBe(false)
    await laisser()
    banc.back.ajouterSalle('K7M2QX', [])
    expect(banc.client.envoyer(messageRejoindre('c1', 'K7M2QX', 3))).toBe(true)
    expect(banc.reseau.dernier.envoyes.at(-1)).toEqual({
      v: 1,
      type: 'room.join',
      id: 'c1',
      payload: { code: 'K7M2QX', seq: 3 },
    })
  })

  it('donne des identifiants d’intention valides et tous differents', () => {
    banc = monter()
    const ids = [banc.client.nouvelId(), banc.client.nouvelId(), banc.client.nouvelId()]
    expect(new Set(ids).size).toBe(3)
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
  })

  it("regle l'ecart d'horloge sur l'heure du serveur", async () => {
    vi.setSystemTime(new Date('2026-12-20T20:00:00Z'))
    banc = monter()
    // le faux serveur donne SON heure (la meme horloge simulee) : l'ecart est nul
    banc.client.demarrer()
    await laisser()
    expect(banc.client.ecartHorlogeMs).toBe(0)
  })

  it('ignore une heure de serveur illisible : l’ecart reste nul', async () => {
    const socket = socketManuel()
    banc = monter({ creerSocket: () => socket })
    banc.client.demarrer()
    await laisser()
    socket.onopen?.(new Event('open'))
    socket.recevoir({
      v: 1,
      type: 'welcome',
      payload: { version: 1, heureServeur: 'hier', pingSecondes: 25, silenceMaxSecondes: 60 },
    })
    expect(banc.client.etat).toBe('connecte')
    expect(banc.client.ecartHorlogeMs).toBe(0)
  })
})

describe('ClientTempsReel : le battement de coeur', () => {
  it('envoie un ping toutes les pingSecondes et garde la ligne tant que le pong revient', async () => {
    banc = monter()
    banc.client.demarrer()
    await laisser()
    await avancer(25_000)
    expect(banc.reseau.dernier.envoyes.filter((m) => m.type === 'ping')).toHaveLength(1)
    await avancer(DELAI_PONG_MS + 1)
    await avancer(25_000)
    expect(banc.reseau.dernier.envoyes.filter((m) => m.type === 'ping')).toHaveLength(2)
    expect(banc.client.etat).toBe('connecte')
    expect(banc.reseau.sockets).toHaveLength(1)
    // Les pong ne sont jamais rendus a l'ecouteur.
    expect(banc.messages).toEqual([])
  })

  it('coupe la ligne et se reconnecte quand le pong ne vient pas en 10 secondes', async () => {
    banc = monter()
    banc.serveur.repondreAuxPings = false
    banc.client.demarrer()
    await laisser()
    await avancer(25_000)
    expect(banc.client.etat).toBe('connecte')
    await avancer(DELAI_PONG_MS)
    expect(banc.client.etat).toBe('attente')
    expect(banc.reseau.sockets[0]?.fermeParLeClient).toBe(1000)

    banc.serveur.repondreAuxPings = true
    await avancer(ATTENTE_MIN_MS)
    expect(banc.client.etat).toBe('connecte')
    expect(banc.reseau.sockets).toHaveLength(2)
    expect(banc.tickets).toHaveLength(2)
  })

  it('ne lance pas un second ping tant que le premier attend sa reponse', async () => {
    banc = monter()
    banc.serveur.repondreAuxPings = false
    banc.client.demarrer()
    await laisser()
    banc.client.reveiller()
    banc.client.reveiller()
    expect(banc.reseau.dernier.envoyes.filter((m) => m.type === 'ping')).toHaveLength(1)
  })
})

describe('ClientTempsReel : la reconnexion', () => {
  it('attend 1 s, puis 2, 4, 8, 16, puis 30 s au plus, et repart de 1 s des que la connexion reussit', async () => {
    banc = monter()
    banc.reseau.injoignable = true
    banc.client.demarrer()
    await laisser()
    const attentes: (number | null)[] = []
    for (let k = 0; k < 7; k++) {
      expect(banc.client.etat).toBe('attente')
      const attente = banc.client.attenteProgrammee
      attentes.push(attente)
      await avancer((attente as number) + 1)
    }
    expect(attentes).toEqual([1000, 2000, 4000, 8000, 16_000, ATTENTE_MAX_MS, ATTENTE_MAX_MS])
    expect(banc.client.nombreEchecs).toBe(8)
    // Un nouveau ticket a CHAQUE tentative
    expect(new Set(banc.tickets).size).toBe(banc.tickets.length)
    expect(banc.tickets.length).toBeGreaterThanOrEqual(7)

    // Le serveur revient : connecte, le compteur repart de zero
    banc.reseau.injoignable = false
    await avancer(ATTENTE_MAX_MS + 1)
    expect(banc.client.etat).toBe('connecte')
    expect(banc.client.nombreEchecs).toBe(0)
    banc.serveur.couperToutes()
    await laisser()
    expect(banc.client.attenteProgrammee).toBe(ATTENTE_MIN_MS)
  })

  it('ajoute de l’aleatoire : plus ou moins 20 %', async () => {
    banc = monter({ hasard: () => 0 })
    banc.reseau.injoignable = true
    banc.client.demarrer()
    await laisser()
    expect(banc.client.attenteProgrammee).toBe(ATTENTE_MIN_MS * (1 - ALEA_ATTENTE))
    banc.client.arreter()

    banc = monter({ hasard: () => 1 })
    banc.reseau.injoignable = true
    banc.client.demarrer()
    await laisser()
    expect(banc.client.attenteProgrammee).toBe(ATTENTE_MIN_MS * (1 + ALEA_ATTENTE))
  })

  it('se reconnecte quand le serveur coupe la ligne (1006, 4004, 4008), avec un ticket neuf', async () => {
    banc = monter()
    banc.client.demarrer()
    await laisser()
    for (const code of [1006, 4004, 4008]) {
      banc.serveur.couperToutes(code)
      await laisser()
      expect(banc.client.etat).toBe('attente')
      await avancer(ATTENTE_MAX_MS)
      expect(banc.client.etat).toBe('connecte')
    }
    expect(banc.connexions).toHaveLength(4)
    expect(new Set(banc.tickets).size).toBe(4)
  })

  it('un ticket refuse (4001) en demande un neuf et reessaie', async () => {
    banc = monter()
    banc.serveur.refuserProchainTicket = true
    banc.client.demarrer()
    await laisser()
    expect(nomsEtats(banc)).toEqual(['connexion', 'attente'])
    await avancer(ATTENTE_MIN_MS)
    expect(banc.client.etat).toBe('connecte')
    expect(banc.tickets).toHaveLength(2)
    expect(banc.tickets[0]).not.toBe(banc.tickets[1])
  })

  it('un debit depasse (4006) fait attendre au moins 10 secondes', async () => {
    banc = monter()
    banc.serveur.fermerProchainHelloAvec = 4006
    banc.client.demarrer()
    await laisser()
    expect(banc.client.attenteProgrammee).toBe(ATTENTE_TROP_DE_REQUETES_MS)
    await avancer(ATTENTE_TROP_DE_REQUETES_MS - 1)
    expect(banc.client.etat).toBe('attente')
    await avancer(1)
    expect(banc.client.etat).toBe('connecte')
  })

  it.each([
    [1009, 'client-invalide'],
    [4005, 'client-invalide'],
    [4002, 'version'],
    [4003, 'trop-de-connexions'],
  ] as const)('la fermeture %i : on ne reessaie pas (%s)', async (code, raison) => {
    banc = monter()
    banc.serveur.fermerProchainHelloAvec = code
    banc.client.demarrer()
    await laisser()
    expect(banc.client.etat).toBe('abandonne')
    expect(banc.client.raisonAbandon).toBe(raison)
    expect(banc.etats.at(-1)).toEqual(['abandonne', raison])
    await avancer(5 * 60_000)
    expect(banc.reseau.sockets).toHaveLength(1)
    expect(banc.client.attenteProgrammee).toBeNull()
  })

  it('« relancer » repart apres un abandon', async () => {
    banc = monter()
    banc.serveur.fermerProchainHelloAvec = 4003
    banc.client.demarrer()
    await laisser()
    expect(banc.client.etat).toBe('abandonne')
    banc.client.relancer()
    await laisser()
    expect(banc.client.etat).toBe('connecte')
    expect(banc.client.raisonAbandon).toBeNull()
    // « relancer » ne fait rien quand tout va bien
    banc.client.relancer()
    expect(banc.reseau.sockets).toHaveLength(2)
  })

  it('apres server.shutdown, revient apres le delai annonce (plus un peu d’aleatoire), pas avant', async () => {
    banc = monter({ hasard: () => 0.5 })
    banc.client.demarrer()
    await laisser()
    banc.serveur.arretAnnonce(5)
    await laisser()
    expect(banc.messages).toEqual([{ type: 'server.shutdown', reconnexionDans: 5 }])
    expect(banc.client.etat).toBe('attente')
    // 5 s + 0,5 x 20 % = 5,5 s
    expect(banc.client.attenteProgrammee).toBe(5500)
    await avancer(5499)
    expect(banc.client.etat).toBe('attente')
    await avancer(1)
    expect(banc.client.etat).toBe('connecte')
    // L'attente imposee ne sert qu'une fois : la coupure suivante repart de 1 s.
    banc.serveur.couperToutes()
    await laisser()
    expect(banc.client.attenteProgrammee).toBe(ATTENTE_MIN_MS)
  })

  it('welcome qui ne vient pas en 10 secondes : on recommence', async () => {
    // Un serveur qui ouvre la connexion mais ne repond a rien
    const muet = socketManuel()
    banc = monter({ creerSocket: () => muet })
    banc.client.demarrer()
    await laisser()
    muet.onopen?.(new Event('open'))
    await avancer(DELAI_ACCUEIL_MS - 1)
    expect(banc.client.etat).toBe('connexion')
    await avancer(1)
    expect(banc.client.etat).toBe('attente')
  })

  it('reveiller : une connexion perdue repart tout de suite, une connexion ouverte est verifiee par un ping', async () => {
    banc = monter()
    banc.client.demarrer()
    await laisser()
    banc.serveur.couperToutes()
    await laisser()
    expect(banc.client.etat).toBe('attente')
    banc.client.reveiller()
    await laisser()
    expect(banc.client.etat).toBe('connecte')
    expect(banc.reseau.sockets).toHaveLength(2)

    const avantPing = banc.reseau.dernier.envoyes.length
    banc.client.reveiller()
    expect(banc.reseau.dernier.envoyes).toHaveLength(avantPing + 1)
    expect(banc.reseau.dernier.envoyes.at(-1)?.type).toBe('ping')
    await laisser()
    // Rien a faire quand on n'a pas demarre
    banc.client.arreter()
    banc.client.reveiller()
    expect(banc.client.etat).toBe('inactif')
  })
})

describe('ClientTempsReel : le ticket (REST)', () => {
  it('le joueur est inconnu du back (401) : on ne reessaie pas, retour a l’accueil', async () => {
    banc = monter({
      ticket: () => Promise.reject(new ErreurApi('NON_AUTHENTIFIE', 401)),
    })
    banc.client.demarrer()
    await laisser()
    expect(banc.client.etat).toBe('abandonne')
    expect(banc.client.raisonAbandon).toBe('joueur-inconnu')
    await avancer(60_000)
    expect(banc.reseau.sockets).toHaveLength(0)
  })

  it('un 429 fait attendre au moins le Retry-After', async () => {
    const reponses = [new ErreurApi('TROP_DE_REQUETES', 429, 7)]
    banc = monter({
      ticket: () =>
        reponses.length > 0 ? Promise.reject(reponses.shift()) : Promise.resolve('t'.repeat(43)),
    })
    banc.client.demarrer()
    await laisser()
    expect(banc.client.attenteProgrammee).toBe(7000)
  })

  it('une coupure du reseau pendant la demande du ticket : on reessaie avec l’attente croissante', async () => {
    let essais = 0
    banc = monter({
      ticket: () => {
        essais += 1
        return essais < 3
          ? Promise.reject(new ErreurApi('RESEAU', null))
          : Promise.resolve('t'.repeat(43))
      },
    })
    banc.client.demarrer()
    await laisser()
    expect(banc.client.attenteProgrammee).toBe(1000)
    await avancer(1000)
    expect(banc.client.attenteProgrammee).toBe(2000)
    await avancer(2000)
    expect(essais).toBe(3)
    expect(banc.reseau.sockets).toHaveLength(1)
  })

  it('une erreur inattendue du ticket (pas une erreur de l’API) se traite comme une coupure', async () => {
    banc = monter({ ticket: () => Promise.reject(new Error('boum')) })
    banc.client.demarrer()
    await laisser()
    expect(banc.client.attenteProgrammee).toBe(1000)
  })

  it('une connexion impossible a creer (exception) : on reessaie', async () => {
    banc = monter({
      creerSocket: () => {
        throw new Error('adresse refusee')
      },
    })
    banc.client.demarrer()
    await laisser()
    expect(banc.client.etat).toBe('attente')
  })
})

describe('ClientTempsReel : arret et messages du serveur', () => {
  it('arreter ferme la connexion proprement (1000), n’appelle plus personne et ne se reconnecte pas', async () => {
    banc = monter()
    banc.client.demarrer()
    await laisser()
    const socket = banc.reseau.dernier
    banc.client.arreter()
    expect(socket.fermeParLeClient).toBe(1000)
    expect(banc.client.etat).toBe('inactif')
    await avancer(5 * 60_000)
    expect(banc.reseau.sockets).toHaveLength(1)
    expect(banc.etats.at(-1)).toEqual(['inactif', null])
  })

  it('arreter pendant la demande du ticket : la reponse tardive ne rouvre rien', async () => {
    let rendre: (ticket: string) => void = () => undefined
    banc = monter({ ticket: () => new Promise<string>((resolve) => (rendre = resolve)) })
    banc.client.demarrer()
    banc.client.arreter()
    rendre('t'.repeat(43))
    await laisser()
    expect(banc.reseau.sockets).toHaveLength(0)
    expect(banc.client.etat).toBe('inactif')
  })

  it('une demande de ticket qui echoue apres un arret ne programme rien', async () => {
    let refuser: (erreur: unknown) => void = () => undefined
    banc = monter({ ticket: () => new Promise<string>((_, reject) => (refuser = reject)) })
    banc.client.demarrer()
    banc.client.arreter()
    refuser(new ErreurApi('RESEAU', null))
    await laisser()
    expect(banc.client.attenteProgrammee).toBeNull()
  })

  it('rend a l’ecouteur les messages du serveur apres welcome, ignore le reste', async () => {
    banc = monter()
    banc.back.ajouterSalle('K7M2QX', [])
    const membre = banc.back.ajouterMembre('K7M2QX', 'Léa')
    void membre
    banc.client.demarrer()
    await laisser()
    const socket = banc.reseau.dernier
    const recevoir = async (trame: string) => {
      socket.onmessage?.(new MessageEvent('message', { data: trame }))
      await laisser()
    }
    await recevoir('pas du json')
    await recevoir(JSON.stringify({ v: 2, type: 'ack', id: 'x', payload: {} }))
    await recevoir(JSON.stringify({ v: 1, type: 'ack', payload: {} }))
    await recevoir(JSON.stringify({ v: 1, type: 'type.de.demain', payload: { a: 1 } }))
    await recevoir(JSON.stringify({ v: 1, type: 'welcome', payload: { version: 1 } }))
    expect(banc.messages).toEqual([])
    expect(banc.client.messagesRejetes).toBe(4)

    await recevoir(JSON.stringify({ v: 1, type: 'ack', id: 'c9', payload: { seq: 2 } }))
    expect(banc.messages).toEqual([{ type: 'ack', id: 'c9', seq: 2 }])
  })

  it('ignore un message qui arrive avant welcome, et ceux d’une ancienne connexion', async () => {
    banc = monter()
    banc.client.demarrer()
    await laisser()
    const ancien = banc.reseau.dernier
    banc.serveur.couperToutes()
    await avancer(ATTENTE_MIN_MS)
    expect(banc.reseau.sockets).toHaveLength(2)
    // L'ancienne connexion parle encore : personne n'ecoute
    ancien.onmessage?.(
      new MessageEvent('message', {
        data: JSON.stringify({ v: 1, type: 'ack', id: 'c1', payload: {} }),
      }),
    )
    await laisser()
    expect(banc.messages).toEqual([])
  })

  it('une coupure avant welcome se traite comme les autres', async () => {
    const socket = socketManuel()
    banc = monter({ creerSocket: () => socket })
    banc.client.demarrer()
    await laisser()
    socket.onopen?.(new Event('open'))
    socket.onerror?.(new Event('error'))
    socket.onclose?.(new CloseEvent('close', { code: 1006 }))
    expect(banc.client.etat).toBe('attente')
  })
})
