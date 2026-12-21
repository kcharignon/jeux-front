import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FauxBack } from '../../../tests/faux-back'
import { FauxTempsReel } from '../../../tests/faux-temps-reel'
import { FauxReseau, type FauxWebSocket } from '../../../tests/faux-websocket'
import type { Salle } from '../../api/types'
import { ATTENTE_MIN_MS, type SocketLike } from './client'
import type { FabriqueTempsReel } from './instance'
import { RELANCE_JOIN_MS, SuiviSalle, type EtatSuivi } from './suiviSalle'

// Suivre une salle en direct, de bout en bout cote client : un vrai SuiviSalle, un vrai ClientTempsReel, un faux serveur
// temps reel branche sur le faux back REST (memes salles, memes evenements) ; seul le WebSocket est faux, en memoire.

const CODE = 'K7M2QX'

interface Banc {
  back: FauxBack
  serveur: FauxTempsReel
  reseau: FauxReseau
  /** Le joueur qui suit la salle (l'hote). */
  moi: string
  suivi: SuiviSalle
  etats: EtatSuivi[]
  salleRest: Salle
}

const rest = (
  back: FauxBack,
  utilisateur: string,
  methode: string,
  chemin: string,
  corps: unknown = null,
) => back.traiter({ methode, chemin, authorization: `Bearer ${utilisateur}`, corps })

function fabriqueDe(banc: Pick<Banc, 'back' | 'reseau'>, uuid: string): FabriqueTempsReel {
  return {
    url: 'ws://test/ws',
    creerSocket: banc.reseau.creerSocket,
    demanderTicket: async () => {
      const reponse = rest(banc.back, uuid, 'POST', '/api/v1/realtime/tickets')
      return (reponse.corps as { ticket: string }).ticket
    },
    hasard: () => 0.5,
  }
}

/** Une salle de deux (Léa hote, Tom) que Léa suit ; `initiale` : part-elle de la lecture REST (sinon d'un etat vide) ? */
function monter(options: { initiale?: boolean; demarrer?: boolean } = {}): Banc {
  const back = new FauxBack()
  back.ajouterSalle(CODE, ['Léa'])
  const moi = back.salles.get(CODE)!.membres[0]!.id
  back.ajouterMembre(CODE, 'Tom')
  const serveur = new FauxTempsReel(back)
  const reseau = new FauxReseau(serveur)
  const salleRest = back.vuePour(back.salles.get(CODE)!, moi)
  const etats: EtatSuivi[] = []
  const banc = { back, serveur, reseau, moi, etats, salleRest } as Banc
  banc.suivi = new SuiviSalle(
    CODE,
    options.initiale === false ? null : salleRest,
    fabriqueDe(banc, moi),
    (etat) => etats.push(etat),
  )
  if (options.demarrer !== false) banc.suivi.demarrer()
  return banc
}

const avancer = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const laisser = () => vi.advanceTimersByTimeAsync(0)

/** Le membre (identifiant public) d'un joueur du faux back. */
const idPublic = (banc: Banc, uuid: string) => banc.back.membreDe(uuid)!.membre.publicId
/** Un autre joueur entre par REST, comme depuis un autre navigateur. */
function arrive(banc: Banc, pseudo: string): string {
  const uuid = banc.back.ajouterJoueur(pseudo)
  rest(banc.back, uuid, 'POST', `/api/v1/salles/${CODE}/rejoindre`)
  return uuid
}
const pseudos = (banc: Banc) => banc.suivi.etat.salle?.joueurs.map((j) => j.pseudo)
/** Une connexion pilotee a la main (sans serveur) : on voit ce qui part, on fait arriver ce qu'on veut. */
function socketManuel() {
  const socket: SocketLike & { envoyes: string[]; recevoir(message: unknown): void } = {
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    envoyes: [],
    send: (donnees) => {
      socket.envoyes.push(donnees)
    },
    close: () => undefined,
    recevoir: (message) => {
      socket.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }))
    },
  }
  return socket
}
/** Fait arriver un message du serveur a la connexion en cours, sans passer par le faux serveur. */
function injecter(banc: Banc, message: unknown) {
  const socket = banc.reseau.dernier
  socket.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }))
}
const jointures = (socket: FauxWebSocket) => socket.envoyes.filter((m) => m.type === 'room.join')

let banc: Banc
beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  banc?.suivi.arreter()
  banc?.serveur.arreter()
  vi.useRealTimers()
})

describe('SuiviSalle : arriver en direct', () => {
  it('part de la lecture REST, rejoint avec son seq, et passe « en direct » une fois l’accuse recu', async () => {
    banc = monter()
    expect(banc.suivi.etat.connexion).toBe('connexion')
    expect(banc.suivi.etat.salle).toEqual(banc.salleRest)
    await laisser()

    const join = jointures(banc.reseau.dernier)[0]
    expect(join?.payload).toEqual({ code: CODE, seq: banc.salleRest.seq })
    expect(banc.suivi.etat.connexion).toBe('direct')
    expect(banc.suivi.etat.presents).toEqual([idPublic(banc, banc.moi)])
    // La reprise a `seq` ne renvoie pas d'instantane : on a deja tout
    expect(banc.serveur.envoyes.some((m) => m.type === 'room.snapshot')).toBe(false)
  })

  it('sans etat de depart, demande un instantane (room.join sans seq) et le prend tel quel', async () => {
    banc = monter({ initiale: false })
    await laisser()
    expect(jointures(banc.reseau.dernier)[0]?.payload).toEqual({ code: CODE })
    expect(banc.suivi.etat.salle).toEqual(banc.salleRest)
    expect(banc.suivi.etat.connexion).toBe('direct')
  })

  it('dit « connexion » (sans inquietude) tant que la premiere connexion n’a pas abouti', async () => {
    banc = monter()
    expect(banc.etats.every((e) => e.connexion === 'connexion')).toBe(true)
    await laisser()
    expect(banc.etats.map((e) => e.connexion)).toContain('direct')
  })

  it('une premiere connexion qui n’aboutit pas passe en « reconnexion » et garde l’etat de depart', async () => {
    banc = monter({ demarrer: false })
    banc.reseau.injoignable = true
    banc.suivi.demarrer()
    await laisser()
    expect(banc.suivi.etat.connexion).toBe('reconnexion')
    expect(banc.suivi.etat.salle).toEqual(banc.salleRest)
    expect(banc.suivi.etat.presents).toBeNull()
    banc.reseau.injoignable = false
    await avancer(ATTENTE_MIN_MS)
    expect(banc.suivi.etat.connexion).toBe('direct')
  })
})

describe('SuiviSalle : la salle bouge en direct', () => {
  it('une arrivee, un renommage, un depart de l’hote (le successeur prend sa place) et une partie lancee', async () => {
    banc = monter()
    await laisser()
    const seqDepart = banc.suivi.etat.salle!.seq

    const max = arrive(banc, 'Max')
    await laisser()
    expect(pseudos(banc)).toEqual(['Léa', 'Tom', 'Max'])
    expect(banc.suivi.etat.salle!.seq).toBe(seqDepart + 1)
    expect(banc.suivi.etat.salle!.joueurs.find((j) => j.pseudo === 'Max')).toMatchObject({
      estHote: false,
      estMoi: false,
    })

    rest(banc.back, max, 'PUT', '/api/v1/moi/pseudo', { pseudo: 'Maxime' })
    await laisser()
    expect(pseudos(banc)).toEqual(['Léa', 'Tom', 'Maxime'])

    // Le serveur et le suivi disent la meme chose, case pour case
    const rest1 = banc.back.vuePour(banc.back.salles.get(CODE)!, banc.moi)
    expect(banc.suivi.etat.salle).toEqual(rest1)

    const dessin = rest(banc.back, banc.moi, 'POST', `/api/v1/salles/${CODE}/parties`, {
      jeu: 'dessine-des-mots',
    })
    expect(dessin.statut).toBe(201)
    await laisser()
    expect(banc.suivi.etat.salle!.partie).toEqual(banc.back.salles.get(CODE)!.partie)
    expect(banc.suivi.etat.salle).toEqual(banc.back.vuePour(banc.back.salles.get(CODE)!, banc.moi))
  })

  it('quelqu’un d’autre part : il disparait, l’hote reste l’hote', async () => {
    banc = monter()
    await laisser()
    const max = arrive(banc, 'Max')
    await laisser()
    expect(pseudos(banc)).toEqual(['Léa', 'Tom', 'Max'])

    rest(banc.back, max, 'POST', `/api/v1/salles/${CODE}/quitter`)
    await laisser()
    expect(banc.suivi.etat.salle!.joueurs.map((j) => [j.pseudo, j.estHote, j.estMoi])).toEqual([
      ['Léa', true, true],
      ['Tom', false, false],
    ])
    expect(banc.suivi.etat.salle).toEqual(banc.back.vuePour(banc.back.salles.get(CODE)!, banc.moi))
  })

  it('l’hote part : le serveur dit qui prend sa place, et le suivi le montre', async () => {
    banc = monter()
    const tom = banc.back.salles.get(CODE)!.membres[1]!.id
    const suiviTom = new SuiviSalle(CODE, null, fabriqueDe(banc, tom), () => undefined)
    suiviTom.demarrer()
    await laisser()
    expect(suiviTom.etat.salle!.joueurs.map((j) => [j.pseudo, j.estHote, j.estMoi])).toEqual([
      ['Léa', true, false],
      ['Tom', false, true],
    ])

    rest(banc.back, banc.moi, 'POST', `/api/v1/salles/${CODE}/quitter`)
    await laisser()
    expect(suiviTom.etat.salle!.joueurs.map((j) => [j.pseudo, j.estHote, j.estMoi])).toEqual([
      ['Tom', true, true],
    ])
    expect(suiviTom.etat.salle).toEqual(banc.back.vuePour(banc.back.salles.get(CODE)!, tom))
    suiviTom.arreter()
  })

  it('ignore les evenements d’une autre salle et ceux deja vus', async () => {
    banc = monter()
    await laisser()
    const avant = banc.suivi.etat.salle
    const seq = avant!.seq
    const evenement = (code: string, numero: number) => ({
      v: 1,
      type: 'room.event',
      seq: numero,
      payload: {
        code,
        nom: 'membre.renomme',
        donnees: { membreId: idPublic(banc, banc.moi), pseudo: 'Autre' },
      },
    })
    injecter(banc, evenement('P4R8TN', seq + 1))
    injecter(banc, evenement(CODE, seq))
    injecter(banc, evenement(CODE, 1))
    expect(banc.suivi.etat.salle).toEqual(avant)
    expect(jointures(banc.reseau.dernier)).toHaveLength(1)
  })

  it('ne tient compte ni d’un instantane ni d’une presence d’une autre salle', async () => {
    banc = monter()
    await laisser()
    const avant = banc.suivi.etat
    injecter(banc, { v: 1, type: 'room.presence', payload: { code: 'P4R8TN', presents: [] } })
    injecter(banc, {
      v: 1,
      type: 'room.snapshot',
      payload: {
        salle: { ...banc.salleRest, code: 'P4R8TN' },
        presents: [],
      },
    })
    expect(banc.suivi.etat).toEqual(avant)
  })
})

describe('SuiviSalle : la presence', () => {
  it('montre qui est connecte, et le retire quand sa ligne se coupe', async () => {
    banc = monter()
    await laisser()
    const tom = banc.back.salles.get(CODE)!.membres[1]!.id
    expect(banc.suivi.etat.presents).toEqual([idPublic(banc, banc.moi)])

    const suiviTom = new SuiviSalle(CODE, null, fabriqueDe(banc, tom), () => undefined)
    suiviTom.demarrer()
    await laisser()
    expect(new Set(banc.suivi.etat.presents)).toEqual(
      new Set([idPublic(banc, banc.moi), idPublic(banc, tom)]),
    )
    // Tom est connecte : l'instantane qu'il a recu le dit aussi
    expect(suiviTom.etat.presents).toHaveLength(2)

    // Sa ligne se coupe : il n'est plus present pour les autres (il reste membre)
    banc.serveur.couperJoueur(tom)
    await laisser()
    expect(banc.suivi.etat.presents).toEqual([idPublic(banc, banc.moi)])
    expect(pseudos(banc)).toEqual(['Léa', 'Tom'])
    suiviTom.arreter()
  })

  it('un membre est present avec une seule connexion, meme s’il en a deux (deux onglets)', async () => {
    banc = monter()
    await laisser()
    const second = new SuiviSalle(CODE, null, fabriqueDe(banc, banc.moi), () => undefined)
    second.demarrer()
    await laisser()
    expect(banc.suivi.etat.presents).toEqual([idPublic(banc, banc.moi)])
    expect(banc.serveur.nombreDeConnexions).toBe(2)
    second.arreter()
  })
})

describe('SuiviSalle : la reprise apres une coupure', () => {
  it('garde le dernier etat, dit « reconnexion », puis rejoue ce qui a manque sans rien redemander en entier', async () => {
    banc = monter()
    await laisser()
    const seqAvant = banc.suivi.etat.salle!.seq

    banc.serveur.couperToutes()
    await laisser()
    expect(banc.suivi.etat.connexion).toBe('reconnexion')
    expect(banc.suivi.etat.presents).toBeNull()
    expect(pseudos(banc)).toEqual(['Léa', 'Tom'])

    // Pendant la coupure, la salle bouge : Max arrive, Tom change de nom
    arrive(banc, 'Max')
    rest(banc.back, banc.back.salles.get(CODE)!.membres[1]!.id, 'PUT', '/api/v1/moi/pseudo', {
      pseudo: 'Thomas',
    })
    expect(pseudos(banc)).toEqual(['Léa', 'Tom'])

    await avancer(ATTENTE_MIN_MS)
    expect(banc.suivi.etat.connexion).toBe('direct')
    expect(pseudos(banc)).toEqual(['Léa', 'Thomas', 'Max'])
    expect(banc.suivi.etat.salle).toEqual(banc.back.vuePour(banc.back.salles.get(CODE)!, banc.moi))
    // Reprise a partir du dernier seq : un nouveau ticket, join avec seq, aucun instantane
    expect(jointures(banc.reseau.dernier)[0]?.payload).toEqual({ code: CODE, seq: seqAvant })
    expect(banc.serveur.envoyes.some((m) => m.type === 'room.snapshot')).toBe(false)
    expect(banc.suivi.etat.presents).toEqual([idPublic(banc, banc.moi)])
  })

  it('trop en retard pour le journal : l’instantane remplace tout l’etat local', async () => {
    banc = monter()
    banc.serveur.journalMax = 2
    await laisser()
    banc.serveur.couperToutes()
    await laisser()
    for (const pseudo of ['Max', 'Zoé', 'Eva', 'Noa']) arrive(banc, pseudo)
    await avancer(ATTENTE_MIN_MS)
    expect(banc.serveur.envoyes.filter((m) => m.type === 'room.snapshot')).toHaveLength(1)
    expect(pseudos(banc)).toEqual(['Léa', 'Tom', 'Max', 'Zoé', 'Eva', 'Noa'])
    expect(banc.suivi.etat.salle).toEqual(banc.back.vuePour(banc.back.salles.get(CODE)!, banc.moi))
  })

  it('apres plusieurs coupures de suite, la salle finit a jour', async () => {
    banc = monter()
    await laisser()
    for (const pseudo of ['Max', 'Zoé', 'Eva']) {
      banc.serveur.couperToutes()
      await laisser()
      arrive(banc, pseudo)
      await avancer(30_000)
    }
    expect(banc.suivi.etat.connexion).toBe('direct')
    expect(banc.suivi.etat.salle).toEqual(banc.back.vuePour(banc.back.salles.get(CODE)!, banc.moi))
  })

  it('un arret annonce (server.shutdown) : meme chemin, apres le delai annonce', async () => {
    banc = monter()
    await laisser()
    banc.serveur.arretAnnonce(3)
    await laisser()
    expect(banc.suivi.etat.connexion).toBe('reconnexion')
    arrive(banc, 'Max')
    // 3 s annoncees, plus la gigue (jusqu'a 20 %)
    await avancer(3000)
    expect(banc.suivi.etat.connexion).toBe('reconnexion')
    await avancer(700)
    expect(banc.suivi.etat.connexion).toBe('direct')
    expect(pseudos(banc)).toEqual(['Léa', 'Tom', 'Max'])
  })
})

describe('SuiviSalle : un trou dans les numeros', () => {
  const renommage = (banc: Banc, seq: number, pseudo: string) => ({
    v: 1,
    type: 'room.event',
    seq,
    payload: {
      code: CODE,
      nom: 'membre.renomme',
      donnees: { membreId: idPublic(banc, banc.moi), pseudo },
    },
  })

  it('un seq qui saute : on redemande l’instantane (room.join sans seq) et on y reprend', async () => {
    banc = monter()
    await laisser()
    const seq = banc.suivi.etat.salle!.seq
    // Le serveur est a jour (Eva est arrivee) ; on fait croire au client qu'un evenement a ete saute
    injecter(banc, renommage(banc, seq + 5, 'Fantome'))
    expect(jointures(banc.reseau.dernier)).toHaveLength(2)
    expect(jointures(banc.reseau.dernier)[1]?.payload).toEqual({ code: CODE })
    arrive(banc, 'Eva')
    await laisser()
    expect(pseudos(banc)).toEqual(['Léa', 'Tom', 'Eva'])
    expect(pseudos(banc)).not.toContain('Fantome')
    expect(banc.suivi.etat.salle).toEqual(banc.back.vuePour(banc.back.salles.get(CODE)!, banc.moi))
    expect(banc.suivi.etat.connexion).toBe('direct')
  })

  it('plusieurs evenements qui sautent d’affilee ne font demander qu’un seul instantane', async () => {
    banc = monter()
    await laisser()
    const seq = banc.suivi.etat.salle!.seq
    injecter(banc, renommage(banc, seq + 4, 'A'))
    injecter(banc, renommage(banc, seq + 5, 'B'))
    injecter(banc, renommage(banc, seq + 6, 'C'))
    expect(jointures(banc.reseau.dernier)).toHaveLength(2)
    await laisser()
    // Le deuxieme join a recu son instantane et son accuse : on peut en redemander un si ca saute encore
    injecter(banc, renommage(banc, seq + 9, 'D'))
    expect(jointures(banc.reseau.dernier)).toHaveLength(3)
  })

  it('un accuse dont le seq n’est pas celui de notre etat fait redemander l’instantane', async () => {
    banc = monter()
    await laisser()
    const seq = banc.suivi.etat.salle!.seq
    const idJoin = jointures(banc.reseau.dernier)[0]!.id
    injecter(banc, { v: 1, type: 'ack', id: idJoin, payload: { seq: seq + 3 } })
    expect(jointures(banc.reseau.dernier)).toHaveLength(2)
    expect(jointures(banc.reseau.dernier)[1]?.payload).toEqual({ code: CODE })
  })

  it('l’accuse d’une autre intention est ignore', async () => {
    banc = monter()
    await laisser()
    injecter(banc, { v: 1, type: 'ack', id: 'autre', payload: { seq: 99 } })
    expect(jointures(banc.reseau.dernier)).toHaveLength(1)
  })

  it('sans etat local, un evenement n’invente rien : l’instantane demande apporte tout', async () => {
    banc = monter({ initiale: false, demarrer: false })
    const socket = socketManuel()
    const suivi = new SuiviSalle(
      CODE,
      null,
      {
        url: 'ws://test/ws',
        creerSocket: () => socket,
        demanderTicket: async () => 'A'.repeat(43),
      },
      () => undefined,
    )
    suivi.demarrer()
    await laisser()
    socket.onopen?.(new Event('open'))
    socket.recevoir({
      v: 1,
      type: 'welcome',
      payload: {
        version: 1,
        heureServeur: '2026-12-20T12:00:00+00:00',
        pingSecondes: 25,
        silenceMaxSecondes: 60,
      },
    })
    const join = socket.envoyes
      .map((m) => JSON.parse(m) as { type: string; id: string })
      .find((m) => m.type === 'room.join')
    expect(join).toBeDefined()

    socket.recevoir({
      v: 1,
      type: 'room.event',
      seq: 5,
      payload: {
        code: CODE,
        nom: 'membre.renomme',
        donnees: { membreId: idPublic(banc, banc.moi), pseudo: 'Fantome' },
      },
    })
    expect(suivi.etat.salle).toBeNull()
    expect(socket.envoyes.filter((m) => m.includes('room.join'))).toHaveLength(1)

    socket.recevoir({
      v: 1,
      type: 'room.snapshot',
      payload: { salle: banc.salleRest, presents: [] },
    })
    socket.recevoir({ v: 1, type: 'ack', id: join!.id, payload: { seq: banc.salleRest.seq } })
    expect(suivi.etat.salle).toEqual(banc.salleRest)
    expect(suivi.etat.connexion).toBe('direct')
    suivi.arreter()
  })
})

describe('SuiviSalle : la partie', () => {
  const trait = (id: number) =>
    ({ op: 'trait', id, couleur: 1, epaisseur: 0, points: [[1, 1]], fin: true }) as const

  /** Lea (l'hote) et Tom sont dans la salle, Lea a lance la partie et la suit. */
  async function avecPartie(): Promise<{ partieId: string }> {
    banc = monter()
    await laisser()
    const lancee = rest(banc.back, banc.moi, 'POST', `/api/v1/salles/${CODE}/parties`, {
      jeu: 'dessine-des-mots',
    })
    const partieId = (lancee.corps as { partie: { id: string } }).partie.id
    banc.suivi.suivrePartie(partieId)
    await laisser()
    return { partieId }
  }

  it('suit la partie sur la connexion de la salle, sans ouvrir une autre connexion', async () => {
    await avecPartie()
    expect(banc.suivi.etat.partie?.statut).toBe('suivie')
    expect(banc.suivi.etat.partie?.vue?.role).toBe('dessinateur')
    expect(banc.reseau.sockets).toHaveLength(1)
  })

  it('suivre la meme partie deux fois ne la rejoint pas deux fois ; une autre la remplace', async () => {
    const { partieId } = await avecPartie()
    banc.suivi.suivrePartie(partieId)
    await laisser()
    expect(banc.serveur.recus.filter((m) => m.type === 'game.join')).toHaveLength(1)
    banc.suivi.suivrePartie('0193f8a0-0000-7000-8000-000000000099')
    await laisser()
    // La premiere est quittee (game.leave), la seconde est inconnue du serveur
    expect(banc.serveur.recus.filter((m) => m.type === 'game.leave')).toHaveLength(1)
    expect(banc.suivi.etat.partie?.statut).toBe('perdue')
  })

  it('sans partie suivie, choisir, deviner et dessiner ne partent pas', async () => {
    banc = monter()
    await laisser()
    expect(banc.suivi.choisirMot('jet-ski')).toBe(false)
    expect(banc.suivi.deviner('bateau')).toBe(false)
    banc.suivi.dessiner(trait(1))
    await laisser()
    expect(banc.serveur.recus.filter((m) => m.type === 'game.action')).toHaveLength(0)
  })

  it('quitter la partie envoie game.leave et vide l’etat ; un message de partie tardif est ignore', async () => {
    const { partieId } = await avecPartie()
    banc.suivi.quitterPartie()
    await laisser()
    expect(banc.suivi.etat.partie).toBeNull()
    expect(banc.serveur.recus.filter((m) => m.type === 'game.leave')).toHaveLength(1)
    injecter(banc, {
      v: 1,
      type: 'game.dessin',
      payload: { partieId, depuis: 0, actions: [{ op: 'annuler' }] },
    })
    expect(banc.suivi.etat.partie).toBeNull()
    // Quitter deux fois est sans effet
    banc.suivi.quitterPartie()
    await laisser()
    expect(banc.serveur.recus.filter((m) => m.type === 'game.leave')).toHaveLength(1)
  })

  it('figer la partie garde sa derniere vue ; arreter la salle ne dit rien de plus', async () => {
    await avecPartie()
    banc.suivi.figerPartie()
    expect(banc.suivi.etat.partie?.statut).toBe('figee')
    expect(banc.suivi.etat.partie?.vue).not.toBeNull()
    banc.suivi.arreter()
    await laisser()
    expect(banc.serveur.recus.filter((m) => m.type === 'game.leave')).toHaveLength(0)
  })

  it('la coupure de la ligne met la partie en « coupee » et la reprise la rejoint toute seule', async () => {
    await avecPartie()
    banc.reseau.injoignable = true
    banc.serveur.couperToutes()
    await laisser()
    expect(banc.suivi.etat.partie?.statut).toBe('coupee')
    expect(banc.suivi.etat.partie?.vue).not.toBeNull()
    banc.reseau.injoignable = false
    await avancer(10_000)
    expect(banc.suivi.etat.partie?.statut).toBe('suivie')
    expect(banc.serveur.recus.filter((m) => m.type === 'game.join')).toHaveLength(2)
  })
})

describe('SuiviSalle : les refus du serveur', () => {
  it('une salle qui n’existe plus (SALLE_INTROUVABLE) : perte, on rend la connexion et on ne boucle pas', async () => {
    banc = monter()
    banc.back.salles.delete(CODE)
    await laisser()
    expect(banc.suivi.etat.perte).toBe('SALLE_INTROUVABLE')
    expect(banc.suivi.etat.connexion).toBe('abandon')
    await avancer(5 * 60_000)
    expect(banc.reseau.sockets).toHaveLength(1)
    expect(banc.reseau.dernier.fermeParLeClient).toBe(1000)
  })

  it('plus membre de la salle (PAS_DANS_LA_SALLE) : perte', async () => {
    banc = monter()
    banc.back.salles.get(CODE)!.membres = banc.back.salles.get(CODE)!.membres.slice(1)
    await laisser()
    expect(banc.suivi.etat.perte).toBe('PAS_DANS_LA_SALLE')
    expect(banc.suivi.etat.connexion).toBe('abandon')
  })

  it('le joueur quitte la salle depuis un autre onglet : il l’apprend, puis plus rien', async () => {
    banc = monter()
    await laisser()
    rest(banc.back, banc.moi, 'POST', `/api/v1/salles/${CODE}/quitter`)
    await laisser()
    expect(banc.suivi.etat.parti).toBe(true)
    expect(banc.suivi.etat.connexion).toBe('abandon')
    expect(banc.suivi.etat.salle!.joueurs.map((j) => j.pseudo)).toEqual(['Tom'])
    expect(banc.reseau.dernier.fermeParLeClient).toBe(1000)
  })

  it('un refus passager du join (ERREUR_INTERNE, debit) : on redemande apres 3 secondes, la ligne reste ouverte', async () => {
    banc = monter()
    await laisser()
    const idJoin = jointures(banc.reseau.dernier)[0]!.id
    injecter(banc, { v: 1, type: 'error', id: idJoin, payload: { code: 'ERREUR_INTERNE' } })
    expect(jointures(banc.reseau.dernier)).toHaveLength(1)
    await avancer(RELANCE_JOIN_MS - 1)
    expect(jointures(banc.reseau.dernier)).toHaveLength(1)
    await avancer(1)
    expect(jointures(banc.reseau.dernier)).toHaveLength(2)
    injecter(banc, {
      v: 1,
      type: 'error',
      id: jointures(banc.reseau.dernier)[1]!.id,
      payload: { code: 'TROP_DE_REQUETES' },
    })
    // La ligne se coupe avant la relance : la relance en attente tombe, la nouvelle ligne ne rejoint qu'une fois
    banc.serveur.couperToutes()
    await laisser()
    await avancer(ATTENTE_MIN_MS)
    expect(banc.reseau.sockets).toHaveLength(2)
    await avancer(RELANCE_JOIN_MS * 2)
    expect(jointures(banc.reseau.dernier)).toHaveLength(1)
  })

  it('une erreur sans id, ou pour une autre intention, ou invalide, ne change rien', async () => {
    banc = monter()
    await laisser()
    const avant = banc.suivi.etat
    injecter(banc, { v: 1, type: 'error', payload: { code: 'SALLE_INTROUVABLE' } })
    injecter(banc, { v: 1, type: 'error', id: 'autre', payload: { code: 'SALLE_INTROUVABLE' } })
    injecter(banc, {
      v: 1,
      type: 'error',
      id: jointures(banc.reseau.dernier)[0]!.id,
      payload: { code: 'REQUETE_INVALIDE' },
    })
    expect(banc.suivi.etat).toEqual(avant)
  })

  it('trop d’onglets ouverts (4003) : on arrete, « relancer » repart', async () => {
    banc = monter({ demarrer: false })
    banc.serveur.fermerProchainHelloAvec = 4003
    banc.suivi.demarrer()
    await laisser()
    expect(banc.suivi.etat.connexion).toBe('abandon')
    expect(banc.suivi.etat.raisonAbandon).toBe('trop-de-connexions')
    banc.suivi.relancer()
    await laisser()
    expect(banc.suivi.etat.connexion).toBe('direct')
    expect(banc.suivi.etat.raisonAbandon).toBeNull()
  })
})

describe('SuiviSalle : la lecture REST en secours', () => {
  it('prend une lecture plus recente, jamais une plus ancienne ni celle d’une autre salle', async () => {
    banc = monter({ demarrer: false })
    banc.reseau.injoignable = true
    banc.suivi.demarrer()
    await laisser()
    const depart = banc.suivi.etat.salle!

    banc.suivi.integrerLecture({ ...depart, seq: depart.seq - 1, joueurs: [] })
    expect(banc.suivi.etat.salle).toEqual(depart)
    banc.suivi.integrerLecture({ ...depart, code: 'P4R8TN', seq: depart.seq + 5, joueurs: [] })
    expect(banc.suivi.etat.salle).toEqual(depart)

    arrive(banc, 'Max')
    const neuve = banc.back.vuePour(banc.back.salles.get(CODE)!, banc.moi)
    banc.suivi.integrerLecture(neuve)
    expect(banc.suivi.etat.salle).toEqual(neuve)
    expect(banc.suivi.etat.connexion).toBe('reconnexion')

    // Le direct revient : les evenements que la lecture a deja integres sont ignores
    banc.reseau.injoignable = false
    await avancer(ATTENTE_MIN_MS)
    expect(banc.suivi.etat.salle).toEqual(neuve)
    expect(banc.suivi.etat.connexion).toBe('direct')
  })

  it('sans aucun etat de depart, la premiere lecture sert', async () => {
    banc = monter({ initiale: false, demarrer: false })
    banc.suivi.integrerLecture(banc.salleRest)
    expect(banc.suivi.etat.salle).toEqual(banc.salleRest)
  })

  it('reveiller est transmis a la connexion (appareil qui se rallume)', async () => {
    banc = monter()
    await laisser()
    banc.serveur.couperToutes()
    await laisser()
    banc.suivi.reveiller()
    await laisser()
    expect(banc.suivi.etat.connexion).toBe('direct')
    expect(banc.suivi.decalageHorlogeMs).toBe(0)
  })
})
