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
import {
  lireActionDessin,
  messageActionDePartie,
  messageQuitterPartie,
  messageSuivrePartie,
} from './protocolePartie'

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
  'game.snapshot',
  'game.dessin',
  'game.event',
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
    ['game.join', messageSuivrePartie('c6', '018f0000-0000-7000-8000-000000000009')],
    ['game.leave', messageQuitterPartie('c7', '018f0000-0000-7000-8000-000000000009')],
    [
      'game.action',
      messageActionDePartie('c8', '018f0000-0000-7000-8000-000000000009', {
        type: 'choisir_mot',
        donnees: { mot: 'jet-ski' },
      }),
    ],
    [
      'game.action',
      messageActionDePartie('c9', '018f0000-0000-7000-8000-000000000009', {
        type: 'deviner',
        donnees: { texte: 'bateau' },
      }),
    ],
    [
      'game.action',
      messageActionDePartie('c10', '018f0000-0000-7000-8000-000000000009', {
        type: 'dessiner',
        donnees: { op: 'trait', id: 1, couleur: 4, epaisseur: 1, points: [[3, 4]], fin: true },
      }),
    ],
    [
      'game.action',
      messageActionDePartie('c11', '018f0000-0000-7000-8000-000000000009', {
        type: 'dessiner',
        donnees: { op: 'annuler' },
      }),
    ],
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
    'game.dessin/invalide-depuis-negatif.json',
    'game.dessin/invalide-sans-action.json',
    'game.event/invalide-nom-inconnu.json',
    'game.event/invalide-sans-seq.json',
    'game.event/invalide-trait-sans-index.json',
    'game.snapshot/invalide-jeu-inconnu.json',
    'game.snapshot/invalide-phase-inconnue.json',
    'game.snapshot/invalide-sans-nombre-d-actions-de-dessin.json',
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
    // Un champ en trop (le dessin dans la vue, le mot dans un « a trouve ») est jete : tests dedies plus bas
    'game.event/invalide-le-mot-dans-un-a-trouve.json',
    'game.snapshot/invalide-avec-le-dessin-dans-la-vue.json',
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
    // Les messages de partie ont leurs propres cles : ils ont leurs tests, plus bas
    if (exemple.type.startsWith('game.')) return
    const message = lireMessageServeur(JSON.stringify(exemple.contenu))
    expect(message).not.toBeNull()
    expect(cles(message).filter((cle) => !CLES_CONNUES.has(cle))).toEqual([])
    // Et l'uuid d'un joueur du message n'est nulle part dans ce que le client garde.
    const uuidDeJoueur = /"(?:joueurId|uuid)":"([^"]+)"/.exec(JSON.stringify(exemple.contenu))?.[1]
    expect(uuidDeJoueur === undefined || !JSON.stringify(message).includes(uuidDeJoueur)).toBe(true)
  })
})

describe('lireMessageServeur : les messages de partie (game.*)', () => {
  const ID = '018f0000-0000-7000-8000-000000000009'
  const lire = (nom: string, type: string): MessageServeur | null => {
    const exemple = exemples.find((e) => e.type === type && e.nom === nom)
    if (!exemple) throw new Error(`exemple introuvable : ${type}/${nom}`)
    return lireMessageServeur(JSON.stringify(exemple.contenu))
  }

  it('lit un instantane, un par role et par phase', () => {
    const vue = (nom: string) => {
      const message = lire(nom, 'game.snapshot')
      if (message?.type !== 'game.snapshot') throw new Error('pas un instantane')
      return message
    }
    const devineur = vue('valide-devineur-pendant-le-dessin.json')
    expect(devineur).toMatchObject({
      partieId: ID,
      seq: 4,
      heureServeurMs: 1766260800000,
      vue: {
        role: 'devineur',
        phase: 'dessin',
        manche: 1,
        manches: 3,
        dessinateur: 'MEMBREAB',
        echeanceMs: 1766260830000,
        mot: null,
        propositions: null,
        indice: '___-___',
        dessinCompte: 2,
        mesTentatives: [{ texte: 'bateau', trouve: false }],
      },
    })
    expect(devineur.vue.joueurs.map((j) => j.aTrouve)).toEqual([false, true, false])
    expect(vue('valide-dessinateur-pendant-le-choix.json').vue.propositions).toHaveLength(3)
    expect(vue('valide-dessinateur-pendant-le-dessin.json').vue.mot).not.toBeNull()
    expect(vue('valide-revelation.json').vue.points).not.toBeNull()
    expect(vue('valide-fin-de-partie.json').vue.classement).not.toBeNull()
    expect(vue('valide-fin-de-partie.json').vue.echeanceMs).toBeNull()
  })

  it('lit le dessin deja fait et un trait en direct, actions reconstruites champ par champ', () => {
    expect(lire('valide-le-dessin-deja-fait.json', 'game.dessin')).toMatchObject({
      type: 'game.dessin',
      partieId: ID,
      depuis: 0,
    })
    expect(lire('valide-un-trait-en-direct.json', 'game.event')).toMatchObject({
      type: 'game.event',
      partieId: ID,
      evenement: { nom: 'dessin.action' },
    })
  })

  it('lit un resultat de tentative et un « a trouve »', () => {
    expect(lire('valide-resultat-de-ma-tentative.json', 'game.event')).toMatchObject({
      evenement: { nom: 'tentative.resultat' },
    })
    expect(lire('valide-quelqu-un-a-trouve.json', 'game.event')).toMatchObject({
      evenement: { nom: 'joueur.a_trouve', joueur: expect.stringMatching(/^[A-Z2-9]{8}$/) },
    })
  })

  it('jette le dessin glisse dans la vue : rien de ce champ n’entre dans l’etat', () => {
    const message = lire('invalide-avec-le-dessin-dans-la-vue.json', 'game.snapshot')
    expect(message).not.toBeNull()
    expect(JSON.stringify(message)).not.toContain('"dessin":')
  })

  it('jette le mot glisse dans un « a trouve » : il n’entre jamais dans ce que le client garde', () => {
    const exemple = exemples.find(
      (e) => e.type === 'game.event' && e.nom === 'invalide-le-mot-dans-un-a-trouve.json',
    )!
    const mot = JSON.stringify(exemple.contenu).match(/"mot":"([^"]+)"/)?.[1]
    expect(mot).toBeDefined()
    const message = lire('invalide-le-mot-dans-un-a-trouve.json', 'game.event')
    expect(message).not.toBeNull()
    expect(JSON.stringify(message)).not.toContain(mot as string)
  })

  it('jette un message de partie dont l’identifiant n’est pas un uuid, ou une vue sans phase', () => {
    const base = (charge: unknown) => JSON.stringify({ v: 1, type: 'game.dessin', payload: charge })
    expect(
      lireMessageServeur(
        base({ partieId: 'pas-un-uuid', depuis: 0, actions: [{ op: 'annuler' }] }),
      ),
    ).toBeNull()
    expect(lireMessageServeur(base({ partieId: ID, depuis: 0, actions: [] }))).toBeNull()
    expect(
      lireMessageServeur(base({ partieId: ID, depuis: 0, actions: [{ op: 'inconnue' }] })),
    ).toBeNull()
  })

  it('une action de dessin illegale est jetee (jamais rejouee), une legale perd ses champs en trop', () => {
    expect(lireActionDessin({ op: 'remplir', x: 320, y: 0, couleur: 1 })).toBeNull()
    expect(lireActionDessin({ op: 'remplir', x: 3, y: 4, couleur: 1, mot: 'chat' })).toEqual({
      op: 'remplir',
      x: 3,
      y: 4,
      couleur: 1,
    })
  })

  it('lit une erreur de partie (PARTIE_INTROUVABLE, PAS_DEVINEUR…) sans la confondre avec celles de la salle', () => {
    for (const code of ['PARTIE_INTROUVABLE', 'ACTION_ILLEGALE', 'PAS_DEVINEUR', 'PARTIE_TERMINEE'])
      expect(
        lireMessageServeur(JSON.stringify({ v: 1, type: 'error', id: 'c9', payload: { code } })),
      ).toEqual({ type: 'error', id: 'c9', code })
  })
})

describe('lireMessageServeur : un message de partie abime est jete, champ par champ', () => {
  type Brut = Record<string, unknown>
  /** Un exemple valide du back, copie pour qu'un test puisse l'abimer. */
  const exemple = (type: string, nom: string): Brut =>
    JSON.parse(
      JSON.stringify(exemples.find((e) => e.type === type && e.nom === nom)!.contenu),
    ) as Brut
  /** Change une valeur au bout d'un chemin (« payload.vue.joueurs.0.id »). */
  function fixer(message: Brut, chemin: string, valeur: unknown): Brut {
    const morceaux = chemin.split('.')
    const dernier = morceaux.pop() as string
    let courant = message as Record<string, unknown>
    for (const morceau of morceaux) courant = courant[morceau] as Record<string, unknown>
    courant[dernier] = valeur
    return message
  }
  const lire = (message: unknown) => lireMessageServeur(JSON.stringify(message))
  const ID_MEMBRE = 'MEMBREAB'

  it.each<[string, string, unknown]>([
    ['un identifiant de partie qui n’est pas un uuid', 'payload.partieId', 'pas-un-uuid'],
    ['un jeu inconnu', 'payload.jeu', 'morpion'],
    ['un seq negatif', 'payload.seq', -1],
    ['une heure de serveur illisible', 'payload.heureServeurMs', 'midi'],
    ['une charge qui n’est pas un objet', 'payload', 'rien'],
    ['une vue qui n’est pas un objet', 'payload.vue', 'vue'],
    ['un role inconnu', 'payload.vue.role', 'arbitre'],
    ['une phase inconnue', 'payload.vue.phase', 'pause'],
    ['une manche trop grande', 'payload.vue.manche', 9],
    ['zero manche', 'payload.vue.manches', 0],
    ['un dessinateur qui n’est pas un identifiant de membre', 'payload.vue.dessinateur', 'tom'],
    ['une echeance negative', 'payload.vue.echeanceMs', -5],
    ['des joueurs qui ne sont pas une liste', 'payload.vue.joueurs', 'tous'],
    ['un joueur qui n’est pas un objet', 'payload.vue.joueurs.0', 3],
    ['un joueur sans identifiant valide', 'payload.vue.joueurs.0.id', 'x'],
    ['un joueur aux points illisibles', 'payload.vue.joueurs.0.points', 'beaucoup'],
    ['un joueur sans « a trouve » booleen', 'payload.vue.joueurs.0.aTrouve', 'oui'],
    [
      'neuf joueurs',
      'payload.vue.joueurs',
      Array.from({ length: 9 }, () => ({ id: ID_MEMBRE, points: 0, aTrouve: false })),
    ],
    ['deux propositions de mot seulement', 'payload.vue.propositions', ['a', 'b']],
    ['une proposition de mot vide', 'payload.vue.propositions', ['a', 'b', '']],
    ['un mot qui n’est pas du texte', 'payload.vue.mot', 12],
    ['un mot vide', 'payload.vue.mot', ''],
    ['un indice qui n’est pas fait de _ et de -', 'payload.vue.indice', 'abc'],
    ['un nombre d’actions de dessin hors borne', 'payload.vue.dessinCompte', 401],
    ['des tentatives qui ne sont pas une liste', 'payload.vue.mesTentatives', 'bateau'],
    ['une tentative sans texte', 'payload.vue.mesTentatives', [{ texte: '', trouve: false }]],
    [
      'une tentative sans « trouve » booleen',
      'payload.vue.mesTentatives',
      [{ texte: 'a', trouve: 1 }],
    ],
    ['des points qui ne sont pas un objet', 'payload.vue.points', [1]],
    ['des points d’un membre inconnu', 'payload.vue.points', { tom: 4 }],
    ['des points illisibles', 'payload.vue.points', { [ID_MEMBRE]: 'x' }],
    ['un classement qui n’est pas une liste', 'payload.vue.classement', 'premier'],
    [
      'une ligne de classement sans joueur valide',
      'payload.vue.classement',
      [{ joueur: 'x', points: 1 }],
    ],
    [
      'une ligne de classement sans points',
      'payload.vue.classement',
      [{ joueur: ID_MEMBRE, points: 'x' }],
    ],
  ])('un instantane avec %s est jete', (_nom, chemin, valeur) => {
    const message = exemple('game.snapshot', 'valide-devineur-pendant-le-dessin.json')
    expect(lire(fixer(message, chemin, valeur))).toBeNull()
  })

  it('le mot et les propositions ne sont gardes que la ou le protocole les promet', () => {
    const lu = (
      chemin: string,
      valeur: unknown,
      base = 'valide-devineur-pendant-le-dessin.json',
    ) => {
      const message = lire(fixer(exemple('game.snapshot', base), chemin, valeur))
      expect(message).toMatchObject({ type: 'game.snapshot' })
      return (message as { vue: { mot: string | null; propositions: string[] | null } }).vue
    }
    // Un devineur (ou un spectateur) a qui un serveur fautif enverrait le mot : il n'entre pas dans l'etat
    expect(lu('payload.vue.mot', 'jet-ski').mot).toBeNull()
    expect(lu('payload.vue.propositions', ['a', 'b', 'c']).propositions).toBeNull()
    expect(lu('payload.vue.role', 'spectateur').mot).toBeNull()
    // ... meme a la phase du choix, ou pendant la fin
    expect(lu('payload.vue.phase', 'choix').mot).toBeNull()
    expect(lu('payload.vue.phase', 'fin').mot).toBeNull()
    // Le dessinateur garde le mot pendant le dessin et tout le monde a la revelation
    const dessinateur = fixer(
      fixer(
        exemple('game.snapshot', 'valide-devineur-pendant-le-dessin.json'),
        'payload.vue.role',
        'dessinateur',
      ),
      'payload.vue.mot',
      'jet-ski',
    )
    expect(lire(dessinateur)).toMatchObject({ vue: { mot: 'jet-ski' } })
    const revelation = fixer(
      fixer(
        exemple('game.snapshot', 'valide-devineur-pendant-le-dessin.json'),
        'payload.vue.phase',
        'revelation',
      ),
      'payload.vue.mot',
      'jet-ski',
    )
    expect(lire(revelation)).toMatchObject({ vue: { mot: 'jet-ski' } })
    // Les propositions : seulement le dessinateur qui choisit
    const choix = fixer(
      fixer(
        fixer(
          exemple('game.snapshot', 'valide-devineur-pendant-le-dessin.json'),
          'payload.vue.role',
          'dessinateur',
        ),
        'payload.vue.phase',
        'choix',
      ),
      'payload.vue.propositions',
      ['a', 'b', 'c'],
    )
    expect(lire(choix)).toMatchObject({ vue: { propositions: ['a', 'b', 'c'] } })
  })

  it('le dessin : une liste d’actions vide, trop longue ou illisible est jetee', () => {
    const base = () => exemple('game.dessin', 'valide-le-dessin-deja-fait.json')
    expect(lire(fixer(base(), 'payload.actions', 'trait'))).toBeNull()
    expect(
      lire(
        fixer(
          base(),
          'payload.actions',
          Array.from({ length: 401 }, () => ({ op: 'annuler' })),
        ),
      ),
    ).toBeNull()
    expect(lire(fixer(base(), 'payload.depuis', 400))).toBeNull()
    expect(lire(fixer(base(), 'payload', 'dessin'))).toBeNull()
  })

  it('les evenements : un resultat, un « a trouve » ou un trace abimes sont jetes', () => {
    const trace = () => exemple('game.event', 'valide-un-trait-en-direct.json')
    const resultat = () => exemple('game.event', 'valide-resultat-de-ma-tentative.json')
    const trouve = () => exemple('game.event', 'valide-quelqu-un-a-trouve.json')
    expect(lire(fixer(trace(), 'payload.donnees', 'trait'))).toBeNull()
    expect(lire(fixer(trace(), 'payload.donnees.index', 400))).toBeNull()
    expect(lire(fixer(trace(), 'payload.donnees.action', { op: 'effacer' }))).toBeNull()
    expect(lire(fixer(resultat(), 'payload.donnees.texte', ''))).toBeNull()
    expect(lire(fixer(resultat(), 'payload.donnees.trouve', 'oui'))).toBeNull()
    expect(lire(fixer(trouve(), 'payload.donnees.joueur', 'tom'))).toBeNull()
    expect(lire(fixer(trouve(), 'payload', 'x'))).toBeNull()
    expect(lire(fixer(trouve(), 'payload.partieId', 'x'))).toBeNull()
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
