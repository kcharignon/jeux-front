import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { schemaTempsReel } from '../../../tests/schemas'

import {
  lireMessageServeur,
  messageHello,
  messagePing,
  messageQuitterSuivi,
  messageRejoindre,
  type MessageServeur,
} from './protocole'

// Le protocole v1 contre SES schemas : les exemples figes du back (api/realtime/examples, 98 messages valides et invalides)
// sont rejoues contre les schemas JSON (la copie est coherente), puis contre le lecteur du client (ce qu'il accepte, ce
// qu'il jette, ce qu'il ne laisse jamais entrer dans son etat).

const RACINE = resolve(process.cwd(), 'api/realtime')
interface Exemple {
  readonly type: string
  readonly nom: string
  readonly valide: boolean
  readonly contenu: Record<string, unknown>
}
const exemples: Exemple[] = readdirSync(join(RACINE, 'examples')).flatMap((type) =>
  readdirSync(join(RACINE, 'examples', type)).map((nom) => ({
    type,
    nom,
    valide: nom.startsWith('valide-'),
    contenu: JSON.parse(readFileSync(join(RACINE, 'examples', type, nom), 'utf8')) as Record<
      string,
      unknown
    >,
  })),
)

/** Les types que le serveur envoie au client : ceux que `lireMessageServeur` lit. */
const SERVEUR_VERS_CLIENT = [
  'welcome',
  'room.snapshot',
  'room.event',
  'room.presence',
  'ack',
  'error',
  'pong',
  'server.shutdown',
]
const deServeur = exemples.filter((e) => SERVEUR_VERS_CLIENT.includes(e.type))

describe('les exemples figes du back contre les schemas', () => {
  it('sont la : 98 messages, un dossier par type du protocole', () => {
    expect(exemples).toHaveLength(98)
    expect(new Set(exemples.map((e) => e.type)).size).toBe(18)
  })

  it.each(exemples.map((e) => [`${e.type}/${e.nom}`, e] as const))(
    '%s : le schema le %s',
    (_nom, exemple) => {
      const valider = schemaTempsReel(exemple.type)
      expect(valider(exemple.contenu)).toBe(exemple.valide)
    },
  )
})

describe('les messages du client sont valides pour leur schema', () => {
  const ticket = 'q3H2n0kXw7e-1B9sZr5Yp4TfGv8uJm6LdA_cOiRhNzE'
  it.each([
    ['hello', messageHello(ticket)],
    ['room.join', messageRejoindre('c1', 'K7M2QX', 3)],
    ['room.join', messageRejoindre('c2', 'K7M2QX')],
    ['room.join', messageRejoindre('c3', 'K7M2QX', 0)],
    ['room.leave', messageQuitterSuivi('c4', 'K7M2QX')],
    ['ping', messagePing('c5')],
  ] as const)('%s', (type, message) => {
    const valider = schemaTempsReel(type)
    expect(valider(JSON.parse(JSON.stringify(message)))).toBe(true)
    expect(message.type).toBe(type)
  })

  it('un room.join sans seq ne porte pas de champ seq (le serveur repond alors par un instantane)', () => {
    expect(messageRejoindre('c1', 'K7M2QX').payload).toEqual({ code: 'K7M2QX' })
  })
})

describe('lireMessageServeur : les exemples du serveur', () => {
  it.each(deServeur.filter((e) => e.valide).map((e) => [`${e.type}/${e.nom}`, e] as const))(
    'accepte %s et rend le bon type',
    (_nom, exemple) => {
      const message = lireMessageServeur(JSON.stringify(exemple.contenu))
      expect(message).not.toBeNull()
      expect(message?.type).toBe(exemple.type)
    },
  )

  // Ce que le lecteur LEGER jette parce que le message est inutilisable...
  const JETES = new Set([
    'ack/invalide-sans-id.json',
    'error/invalide-code-en-minuscules.json',
    'error/invalide-code-inconnu.json',
    'error/invalide-sans-code.json',
    'pong/invalide-sans-id.json',
    'room.event/invalide-donnees-d-un-autre-nom.json',
    'room.event/invalide-nom-inconnu.json',
    'room.event/invalide-sans-seq.json',
    'room.event/invalide-seq-zero-texte.json',
    'room.presence/invalide-identifiant-mal-forme.json',
    'room.presence/invalide-sans-code.json',
    'room.snapshot/invalide-partie-sans-identifiant.json',
    'room.snapshot/invalide-sans-presents.json',
    'room.snapshot/invalide-uuid-de-joueur.json',
    'server.shutdown/invalide-texte.json',
    'server.shutdown/invalide-zero.json',
    'welcome/invalide-sans-heure.json',
  ])
  // ... et ce qu'il tolere sans rien en garder : un champ en trop (surtout un uuid de joueur) n'entre jamais dans l'etat,
  // une borne que le serveur seul fait respecter (8 joueurs, doublons) n'est pas verifiee deux fois. Un identifiant de membre
  // qui n'a pas la forme du contrat (un uuid de joueur, une casse fausse) est jete : c'est la cle de l'interface.
  const TOLERES = new Set([
    'ack/invalide-champ-en-trop.json',
    'room.event/invalide-arrivee-avec-uuid.json',
    'room.event/invalide-partie-terminee-avec-un-champ-en-trop.json',
    'room.event/invalide-partie-lancee-avec-uuid-de-joueur.json',
    'room.presence/invalide-avec-seq.json',
    'room.snapshot/invalide-presents-en-double.json',
    'room.snapshot/invalide-trop-de-joueurs.json',
    'welcome/invalide-heure-illisible.json',
  ])
  const invalides = deServeur.filter((e) => !e.valide)

  it('range chaque exemple invalide du serveur dans « jete » ou « tolere » : un nouvel exemple force a choisir', () => {
    for (const e of invalides)
      expect(JETES.has(`${e.type}/${e.nom}`) || TOLERES.has(`${e.type}/${e.nom}`)).toBe(true)
    expect(invalides).toHaveLength(JETES.size + TOLERES.size)
  })

  it.each(
    invalides
      .filter((e) => JETES.has(`${e.type}/${e.nom}`))
      .map((e) => [`${e.type}/${e.nom}`, e] as const),
  )('jette %s', (_nom, exemple) => {
    expect(lireMessageServeur(JSON.stringify(exemple.contenu))).toBeNull()
  })

  // Les cles que le client connait : tout autre nom de champ (un `joueurId`, un `uuid`) ne doit JAMAIS apparaitre.
  const CLES_CONNUES = new Set([
    'type',
    'seq',
    'id',
    'code',
    'accueil',
    'version',
    'heureServeur',
    'pingSecondes',
    'silenceMaxSecondes',
    'salle',
    'presents',
    'capacite',
    'expireLe',
    'joueurs',
    'pseudo',
    'estHote',
    'estMoi',
    'partie',
    'jeu',
    'evenement',
    'nom',
    'membre',
    'membreId',
    'nouvelHoteId',
    'partieId',
    'reconnexionDans',
  ])
  const cles = (valeur: unknown): string[] => {
    if (Array.isArray(valeur)) return valeur.flatMap(cles)
    if (typeof valeur !== 'object' || valeur === null) return []
    return Object.entries(valeur).flatMap(([cle, v]) => [cle, ...cles(v)])
  }

  it.each(
    invalides
      .filter((e) => TOLERES.has(`${e.type}/${e.nom}`))
      .map((e) => [`${e.type}/${e.nom}`, e] as const),
  )('tolere %s sans garder aucun champ inconnu', (_nom, exemple) => {
    const message = lireMessageServeur(JSON.stringify(exemple.contenu))
    expect(message).not.toBeNull()
    expect(cles(message).filter((cle) => !CLES_CONNUES.has(cle))).toEqual([])
    // Et l'uuid d'un joueur du message n'est nulle part dans ce que le client garde.
    const uuidDeJoueur = /"(?:joueurId|uuid)":"([^"]+)"/.exec(JSON.stringify(exemple.contenu))?.[1]
    expect(uuidDeJoueur === undefined || !JSON.stringify(message).includes(uuidDeJoueur)).toBe(true)
  })
})

describe('lireMessageServeur : les messages de partie (game.*) ne sont pas encore lus', () => {
  // Les ecrans de jeu viennent avec JF-007 : d'ici la, un message de partie n'est ni une erreur ni un risque. Il est reconnu comme
  // « inconnu » (ignore), valide ou non, et rien de sa charge n'entre dans ce que le client rend.
  const deJeu = exemples.filter((e) =>
    ['game.snapshot', 'game.event', 'game.dessin'].includes(e.type),
  )

  it('compte les exemples de partie envoyes par le serveur', () => {
    expect(deJeu.length).toBeGreaterThanOrEqual(10)
  })

  it.each(deJeu.map((e) => [`${e.type}/${e.nom}`, e] as const))('ignore %s', (_nom, exemple) => {
    expect(lireMessageServeur(JSON.stringify(exemple.contenu))).toEqual({ type: 'inconnu' })
  })

  it('lit une erreur de partie (PARTIE_INTROUVABLE, PAS_DEVINEUR…) sans la confondre avec celles de la salle', () => {
    for (const code of ['PARTIE_INTROUVABLE', 'ACTION_ILLEGALE', 'PAS_DEVINEUR', 'PARTIE_TERMINEE'])
      expect(
        lireMessageServeur(JSON.stringify({ v: 1, type: 'error', id: 'c9', payload: { code } })),
      ).toEqual({ type: 'error', id: 'c9', code })
  })
})

describe('lireMessageServeur : ce qu’il rend', () => {
  const lire = (message: unknown): MessageServeur | null =>
    lireMessageServeur(JSON.stringify(message))

  it('lit un evenement de salle, un par nom', () => {
    expect(
      lire({
        v: 1,
        type: 'room.event',
        seq: 4,
        payload: {
          code: 'K7M2QX',
          nom: 'membre.arrive',
          donnees: { membre: { id: 'ZP9D4E6F', pseudo: 'Chloé', estHote: false } },
        },
      }),
    ).toEqual({
      type: 'room.event',
      seq: 4,
      code: 'K7M2QX',
      evenement: {
        nom: 'membre.arrive',
        membre: { id: 'ZP9D4E6F', pseudo: 'Chloé', estHote: false },
      },
    })
    expect(
      lire({
        v: 1,
        type: 'room.event',
        seq: 5,
        payload: {
          code: 'K7M2QX',
          nom: 'membre.parti',
          donnees: { membreId: 'ZP9D4E6F', nouvelHoteId: null },
        },
      }),
    ).toMatchObject({
      evenement: { nom: 'membre.parti', membreId: 'ZP9D4E6F', nouvelHoteId: null },
    })
    expect(
      lire({
        v: 1,
        type: 'room.event',
        seq: 6,
        payload: {
          code: 'K7M2QX',
          nom: 'membre.renomme',
          donnees: { membreId: 'ZP9D4E6F', pseudo: 'Zoé' },
        },
      }),
    ).toMatchObject({ evenement: { nom: 'membre.renomme', pseudo: 'Zoé' } })
    expect(
      lire({
        v: 1,
        type: 'room.event',
        seq: 7,
        payload: {
          code: 'K7M2QX',
          nom: 'partie.lancee',
          donnees: { jeu: 'dessine-des-mots', partieId: '018f0000-0000-7000-8000-000000000009' },
        },
      }),
    ).toMatchObject({
      evenement: {
        nom: 'partie.lancee',
        jeu: 'dessine-des-mots',
        partieId: '018f0000-0000-7000-8000-000000000009',
      },
    })
  })

  it('lit la fin de partie, et jette une fin sans identifiant de partie', () => {
    const fin = (donnees: unknown) =>
      lire({
        v: 1,
        type: 'room.event',
        seq: 8,
        payload: { code: 'K7M2QX', nom: 'partie.terminee', donnees },
      })
    expect(fin({ partieId: '018f0000-0000-7000-8000-000000000009' })).toEqual({
      type: 'room.event',
      seq: 8,
      code: 'K7M2QX',
      evenement: { nom: 'partie.terminee', partieId: '018f0000-0000-7000-8000-000000000009' },
    })
    expect(fin({})).toBeNull()
    expect(fin('x')).toBeNull()
  })

  it('un ack sans seq, une erreur sans id', () => {
    expect(lire({ v: 1, type: 'ack', id: 'c1', payload: {} })).toEqual({
      type: 'ack',
      id: 'c1',
      seq: null,
    })
    expect(lire({ v: 1, type: 'error', payload: { code: 'REQUETE_INVALIDE' } })).toEqual({
      type: 'error',
      id: null,
      code: 'REQUETE_INVALIDE',
    })
    expect(lire({ v: 1, type: 'error', id: 'c3', payload: { code: 'SALLE_INTROUVABLE' } })).toEqual(
      {
        type: 'error',
        id: 'c3',
        code: 'SALLE_INTROUVABLE',
      },
    )
  })

  it('ignore (sans les jeter) un type que ce client ne connait pas : le protocole peut s’enrichir', () => {
    expect(lire({ v: 1, type: 'jeu.demain', payload: {} })).toEqual({ type: 'inconnu' })
  })

  it('jette tout ce qui n’est pas un message : binaire, texte libre, tableau, mauvaise version, sans type', () => {
    expect(lireMessageServeur(new ArrayBuffer(4))).toBeNull()
    expect(lireMessageServeur(null)).toBeNull()
    expect(lireMessageServeur('{pas du json')).toBeNull()
    expect(lireMessageServeur('42')).toBeNull()
    expect(lireMessageServeur('[]')).toBeNull()
    expect(lire({ v: 2, type: 'ack', id: 'c1', payload: {} })).toBeNull()
    expect(lire({ v: 1, payload: {} })).toBeNull()
    expect(lire({ v: 1, type: 7, payload: {} })).toBeNull()
  })

  it('jette un message dont la charge n’a pas la forme attendue (une borne a la fois)', () => {
    const jete = (type: string, payload: unknown, extra: Record<string, unknown> = {}) =>
      expect(lire({ v: 1, type, payload, ...extra })).toBeNull()
    jete('welcome', null)
    jete('welcome', { version: 2, heureServeur: 'x', pingSecondes: 25, silenceMaxSecondes: 60 })
    jete('welcome', { version: 1, heureServeur: 'x', pingSecondes: 0, silenceMaxSecondes: 60 })
    jete('welcome', { version: 1, heureServeur: 'x', pingSecondes: 25, silenceMaxSecondes: 0 })
    jete('room.snapshot', null)
    jete('room.snapshot', { salle: null, presents: [] })
    jete('room.snapshot', { salle: { code: 'K7M2QX' }, presents: [] })
    const salle = { code: 'K7M2QX', capacite: 8, expireLe: 'x', seq: 1, joueurs: [], partie: null }
    jete('room.snapshot', { salle: { ...salle, joueurs: 'oui' }, presents: [] })
    jete('room.snapshot', { salle: { ...salle, joueurs: [{ id: 'A' }] }, presents: [] })
    jete('room.snapshot', { salle: { ...salle, partie: 'x' }, presents: [] })
    jete('room.snapshot', { salle, presents: [1] })
    jete('room.event', { code: 'K7M2QX', nom: 'membre.arrive', donnees: { membre: 3 } }, { seq: 1 })
    jete(
      'room.event',
      { code: 'K7M2QX', nom: 'membre.arrive', donnees: { membre: { id: 'A' } } },
      { seq: 1 },
    )
    jete(
      'room.event',
      { code: 'K7M2QX', nom: 'membre.parti', donnees: { membreId: 'A', nouvelHoteId: 3 } },
      { seq: 1 },
    )
    jete(
      'room.event',
      { code: 'K7M2QX', nom: 'membre.renomme', donnees: { membreId: 'A' } },
      { seq: 1 },
    )
    jete('room.event', { code: 'K7M2QX', nom: 'partie.lancee', donnees: { jeu: 'x' } }, { seq: 1 })
    jete('room.event', { code: 'K7M2QX', nom: 'partie.lancee', donnees: 'x' }, { seq: 1 })
    jete('room.event', null, { seq: 1 })
    jete('room.presence', { code: 'K7M2QX', presents: 'tous' })
    jete('ack', { seq: 'x' }, { id: 'c1' })
    jete('ack', null, { id: 'c1' })
    jete('error', null)
    jete('pong', {})
    jete('server.shutdown', { reconnexionDans: 0 })
    jete('server.shutdown', null)
  })

  it('reconstruit la salle champ par champ : la partie en cours est lue, le reste du serveur n’entre pas', () => {
    const message = lire({
      v: 1,
      type: 'room.snapshot',
      payload: {
        salle: {
          code: 'K7M2QX',
          capacite: 8,
          expireLe: '2026-12-20T20:00:00+00:00',
          seq: 7,
          secret: 'non',
          joueurs: [{ id: 'R4TQ8M2K', pseudo: 'Léa', estHote: true, estMoi: true, uuid: 'non' }],
          partie: { jeu: 'dessine-des-mots', id: '018f0000-0000-7000-8000-000000000009', x: 1 },
        },
        presents: ['R4TQ8M2K'],
      },
    })
    expect(message).toEqual({
      type: 'room.snapshot',
      salle: {
        code: 'K7M2QX',
        capacite: 8,
        expireLe: '2026-12-20T20:00:00+00:00',
        seq: 7,
        joueurs: [{ id: 'R4TQ8M2K', pseudo: 'Léa', estHote: true, estMoi: true }],
        partie: { jeu: 'dessine-des-mots', id: '018f0000-0000-7000-8000-000000000009' },
      },
      presents: ['R4TQ8M2K'],
    })
  })
})
