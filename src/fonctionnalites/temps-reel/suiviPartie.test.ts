import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EVA, LEA, PARTIE_ID, vueDePartie } from '../../../tests/vue-de-partie'

import type { Action } from '../dessin'
import type { MessageClient, MessageServeur } from './protocole'
import type { VueJeu } from './protocolePartie'
import {
  PAS_DESSIN_MS,
  RELANCE_PARTIE_MS,
  RESYNCS_MAX,
  SuiviPartie,
  type EtatPartie,
} from './suiviPartie'

// Le suivi d'une partie, sans reseau ni Vue : on lui prete un lien qui note ce qu'il envoie, et on lui dit ce que le serveur
// dirait. Chaque regle de api/realtime/protocole.md (section « Parties ») a son test.

const PARTIE = PARTIE_ID
const MOI = LEA
const AUTRE = EVA
const vue = vueDePartie

const trait = (id: number, fin = true): Action => ({
  op: 'trait',
  id,
  couleur: 4,
  epaisseur: 1,
  points: [[10, 10]],
  fin,
})

interface Banc {
  suivi: SuiviPartie
  envoyes: MessageClient[]
  etats: EtatPartie[]
  /** Dit au suivi ce que le serveur enverrait. */
  serveur(message: MessageServeur): boolean
  snapshot(vuePartielle?: Partial<VueJeu>, seq?: number, heure?: number): void
  /** L'identifiant du dernier `game.join` envoye. */
  dernierJoin(): string
  /** Le serveur repond au dernier join par un ack. */
  ack(): void
}

function banc(connecte = true, accepte = () => true): Banc {
  const envoyes: MessageClient[] = []
  const etats: EtatPartie[] = []
  let compteur = 0
  const suivi = new SuiviPartie(
    PARTIE,
    {
      envoyer: (message) => {
        // La ligne ne prend rien quand elle est coupee : le message n'est alors ni envoye ni garde
        if (!accepte()) return false
        envoyes.push(message)
        return true
      },
      nouvelId: () => `c${++compteur}`,
    },
    (etat) => etats.push(etat),
  )
  const joins = () => envoyes.filter((m) => m.type === 'game.join')
  const b: Banc = {
    suivi,
    envoyes,
    etats,
    serveur: (message) => suivi.surMessage(message),
    snapshot: (vuePartielle = {}, seq = 1, heure = 1_000_000_000) =>
      void suivi.surMessage({
        type: 'game.snapshot',
        partieId: PARTIE,
        seq,
        heureServeurMs: heure,
        vue: vue(vuePartielle),
      }),
    dernierJoin: () => joins().at(-1)?.id ?? '',
    ack: () => void suivi.surMessage({ type: 'ack', id: b.dernierJoin(), seq: 1 }),
  }
  if (connecte) suivi.surConnecte()
  return b
}

const types = (b: Banc) => b.envoyes.map((m) => m.type)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(5_000)
})
afterEach(() => vi.useRealTimers())

describe('SuiviPartie : joindre et reprendre', () => {
  it('dit game.join des que la connexion est ouverte, et attend la vue', () => {
    const b = banc()
    expect(b.envoyes).toEqual([
      { v: 1, type: 'game.join', id: 'c1', payload: { partieId: PARTIE } },
    ])
    expect(b.suivi.etat.statut).toBe('attente')
    expect(b.suivi.etat.vue).toBeNull()
  })

  it('suit la partie quand le snapshot puis l’ack arrivent', () => {
    const b = banc()
    b.snapshot()
    b.ack()
    expect(b.suivi.etat.statut).toBe('suivie')
    expect(b.suivi.etat.vue?.role).toBe('devineur')
  })

  it('ne dit rien tant que la connexion n’est pas ouverte, puis game.join a l’ouverture', () => {
    const b = banc(false)
    expect(b.envoyes).toEqual([])
    b.suivi.surConnecte()
    expect(types(b)).toEqual(['game.join'])
  })

  it('apres une coupure : garde la derniere vue, redit game.join a la reprise, et la vue recue remplace tout', () => {
    const b = banc()
    b.snapshot({ mesTentatives: [{ texte: 'bateau', trouve: false }] })
    b.ack()
    b.suivi.surDeconnecte()
    expect(b.suivi.etat.statut).toBe('coupee')
    expect(b.suivi.etat.vue?.mesTentatives).toHaveLength(1)

    b.suivi.surConnecte()
    expect(types(b)).toEqual(['game.join', 'game.join'])
    expect(b.dernierJoin()).toBe('c2')
    b.snapshot({ mesTentatives: [] }, 4)
    b.ack()
    expect(b.suivi.etat.statut).toBe('suivie')
    expect(b.suivi.etat.vue?.mesTentatives).toEqual([])
  })

  it('PARTIE_INTROUVABLE au game.join : la partie est perdue ; une erreur passagere est redemandee plus tard', () => {
    const b = banc()
    b.serveur({ type: 'error', id: 'c1', code: 'PARTIE_INTROUVABLE' })
    expect(b.suivi.etat.statut).toBe('perdue')

    const c = banc()
    c.serveur({ type: 'error', id: 'c1', code: 'ERREUR_INTERNE' })
    expect(types(c)).toEqual(['game.join'])
    vi.advanceTimersByTime(RELANCE_PARTIE_MS)
    expect(types(c)).toEqual(['game.join', 'game.join'])
  })

  it('quitter dit game.leave ; figer ne dit rien et ignore la suite', () => {
    const b = banc()
    b.snapshot()
    b.ack()
    b.suivi.quitter()
    expect(b.envoyes.at(-1)).toEqual({
      v: 1,
      type: 'game.leave',
      id: 'c2',
      payload: { partieId: PARTIE },
    })

    const c = banc()
    c.snapshot({ phase: 'fin', echeanceMs: null, classement: [{ joueur: MOI, points: 50 }] })
    c.ack()
    c.suivi.figer()
    expect(c.suivi.etat.statut).toBe('figee')
    expect(c.suivi.etat.vue?.classement).toHaveLength(1)
    const avant = c.envoyes.length
    c.snapshot({ phase: 'choix' }, 9)
    expect(c.suivi.etat.vue?.phase).toBe('fin')
    expect(c.envoyes).toHaveLength(avant)
    c.suivi.surConnecte()
    expect(c.envoyes).toHaveLength(avant)
  })

  it('ne retient que les messages de SA partie', () => {
    const b = banc()
    const autre = '018f0000-0000-7000-8000-000000000010'
    expect(
      b.serveur({
        type: 'game.snapshot',
        partieId: autre,
        seq: 1,
        heureServeurMs: 1,
        vue: vue(),
      }),
    ).toBe(false)
    expect(
      b.serveur({ type: 'game.dessin', partieId: autre, depuis: 0, actions: [trait(1)] }),
    ).toBe(false)
    expect(b.suivi.etat.vue).toBeNull()
    expect(b.serveur({ type: 'ack', id: 'c42', seq: 1 })).toBe(false)
  })
})

describe('SuiviPartie : la vue et le temps', () => {
  it('regle l’echeance sur l’heure du serveur, jamais sur celle de l’appareil seule', () => {
    const b = banc()
    // Le serveur est 10 minutes en avance sur l'appareil : seule la DIFFERENCE compte
    b.snapshot({ echeanceMs: 1_000_000_000 + 12_000 }, 1, 1_000_000_000)
    expect(b.suivi.etat.finLocaleMs).toBe(5_000 + 12_000)
  })

  it('une echeance deja passee donne zero, pas un temps negatif ; sans echeance : rien', () => {
    const b = banc()
    b.snapshot({ echeanceMs: 999_999_000 }, 1, 1_000_000_000)
    expect(b.suivi.etat.finLocaleMs).toBe(5_000)
    b.snapshot({ phase: 'fin', echeanceMs: null }, 2)
    expect(b.suivi.etat.finLocaleMs).toBeNull()
  })

  it('chaque snapshot REMPLACE la vue', () => {
    const b = banc()
    b.snapshot({ phase: 'choix', indice: null }, 1)
    b.snapshot({ phase: 'dessin' }, 2)
    expect(b.suivi.etat.vue?.phase).toBe('dessin')
    b.snapshot({ phase: 'revelation', mot: 'jet-ski', indice: null }, 3)
    expect(b.suivi.etat.vue?.mot).toBe('jet-ski')
  })
})

describe('SuiviPartie : le dessin', () => {
  it('rejoue game.dessin puis ajoute chaque action en direct dont l’index est le bon', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 2 })
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 0, actions: [trait(1), trait(2)] })
    b.ack()
    expect(b.suivi.etat.actions).toHaveLength(2)

    b.serveur({
      type: 'game.event',
      partieId: PARTIE,
      seq: 5,
      evenement: { nom: 'dessin.action', index: 2, action: trait(3) },
    })
    expect(b.suivi.etat.actions).toHaveLength(3)
    // Un index deja recu est ignore
    b.serveur({
      type: 'game.event',
      partieId: PARTIE,
      seq: 5,
      evenement: { nom: 'dessin.action', index: 2, action: trait(3) },
    })
    expect(b.suivi.etat.actions).toHaveLength(3)
    expect(types(b)).toEqual(['game.join'])
  })

  it('un trou (index trop grand) refait game.join', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 0 })
    b.ack()
    b.serveur({
      type: 'game.event',
      partieId: PARTIE,
      seq: 5,
      evenement: { nom: 'dessin.action', index: 3, action: trait(4) },
    })
    expect(b.suivi.etat.actions).toHaveLength(0)
    expect(types(b)).toEqual(['game.join', 'game.join'])
  })

  it('un snapshot qui annonce un autre nombre d’actions que le sien refait game.join', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 0 })
    b.ack()
    b.snapshot({ dessinCompte: 2 }, 2)
    expect(types(b)).toEqual(['game.join', 'game.join'])
  })

  it('hors changement de manche seulement : une nouvelle manche repart d’une feuille vide', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 1 })
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 0, actions: [trait(1)] })
    b.ack()
    const feuille = b.suivi.etat.feuille
    b.snapshot({ manche: 2, phase: 'choix', dessinCompte: 0, indice: null }, 8)
    expect(b.suivi.etat.actions).toEqual([])
    expect(b.suivi.etat.feuille).toBe(feuille + 1)
    expect(types(b)).toEqual(['game.join'])
  })

  it('ne boucle pas : au bout de RESYNCS_MAX reprises sans accord, il garde ce qu’il a', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 5 })
    b.ack()
    for (let i = 0; i < RESYNCS_MAX + 3; i++) {
      b.snapshot({ dessinCompte: 5 }, 2 + i)
      b.ack()
    }
    expect(types(b).filter((t) => t === 'game.join')).toHaveLength(1 + RESYNCS_MAX)
  })

  it('une reprise qui rend le meme dessin n’ajoute que la suite, sans changer de feuille', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 1 })
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 0, actions: [trait(1)] })
    b.ack()
    const feuille = b.suivi.etat.feuille
    b.suivi.surDeconnecte()
    b.suivi.surConnecte()
    b.snapshot({ dessinCompte: 2 }, 3)
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 0, actions: [trait(1), trait(2)] })
    b.ack()
    expect(b.suivi.etat.actions).toEqual([trait(1), trait(2)])
    expect(b.suivi.etat.feuille).toBe(feuille)
  })

  it('une reprise qui rend un AUTRE dessin le remplace (nouvelle feuille)', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 1 })
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 0, actions: [trait(1)] })
    b.ack()
    const feuille = b.suivi.etat.feuille
    b.suivi.surDeconnecte()
    b.suivi.surConnecte()
    b.snapshot({ dessinCompte: 1 }, 3)
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 0, actions: [trait(9)] })
    b.ack()
    expect(b.suivi.etat.actions).toEqual([trait(9)])
    expect(b.suivi.etat.feuille).toBe(feuille + 1)
  })
})

describe('SuiviPartie : dessiner (le dessinateur)', () => {
  function dessinateur(): Banc {
    const b = banc()
    b.snapshot({ role: 'dessinateur', dessinateur: MOI, mot: 'jet-ski' })
    b.ack()
    return b
  }
  const envoiDessin = (b: Banc) =>
    b.envoyes.filter(
      (m) => m.type === 'game.action' && (m.payload as { type: string }).type === 'dessiner',
    )

  it('ajoute le morceau tout de suite a sa feuille et l’envoie : un morceau part sans attendre', () => {
    const b = dessinateur()
    b.suivi.dessiner(trait(1))
    expect(b.suivi.etat.actions).toEqual([trait(1)])
    expect(envoiDessin(b)).toHaveLength(1)
    expect(envoiDessin(b)[0]?.payload).toEqual({
      partieId: PARTIE,
      type: 'dessiner',
      donnees: trait(1),
    })
  })

  it('espace les morceaux d’au moins 100 ms (10 par seconde), dans l’ordre, avec un id d’intention chacun', () => {
    const b = dessinateur()
    for (let i = 1; i <= 5; i++) b.suivi.dessiner(trait(i, i === 5))
    expect(envoiDessin(b)).toHaveLength(1)
    vi.advanceTimersByTime(PAS_DESSIN_MS - 1)
    expect(envoiDessin(b)).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(envoiDessin(b)).toHaveLength(2)
    vi.advanceTimersByTime(3 * PAS_DESSIN_MS)
    expect(
      envoiDessin(b).map((m) => (m.payload as { donnees: { id: number } }).donnees.id),
    ).toEqual([1, 2, 3, 4, 5])
    expect(new Set(envoiDessin(b).map((m) => m.id)).size).toBe(5)
  })

  it('l’echo du serveur (meme index) n’ajoute rien de plus ; le snapshot d’un dessinateur en avance ne fait pas rejoindre', () => {
    const b = dessinateur()
    b.suivi.dessiner(trait(1))
    b.suivi.dessiner(trait(2))
    b.serveur({
      type: 'game.event',
      partieId: PARTIE,
      seq: 3,
      evenement: { nom: 'dessin.action', index: 0, action: trait(1) },
    })
    expect(b.suivi.etat.actions).toHaveLength(2)
    b.snapshot({ role: 'dessinateur', dessinateur: MOI, mot: 'jet-ski', dessinCompte: 1 }, 3)
    expect(types(b).filter((t) => t === 'game.join')).toHaveLength(1)
  })

  it('un morceau refuse (ACTION_ILLEGALE) : on repart de la feuille du serveur', () => {
    const b = dessinateur()
    b.suivi.dessiner(trait(1))
    const id = envoiDessin(b)[0]?.id ?? ''
    b.serveur({ type: 'error', id, code: 'ACTION_ILLEGALE' })
    expect(b.suivi.etat.refus?.code).toBe('ACTION_ILLEGALE')
    expect(types(b).filter((t) => t === 'game.join')).toHaveLength(2)
    const feuille = b.suivi.etat.feuille
    // Le serveur n'a rien : la feuille locale (le morceau refuse) est videe
    b.snapshot({ role: 'dessinateur', dessinateur: MOI, mot: 'jet-ski', dessinCompte: 0 }, 4)
    b.ack()
    expect(b.suivi.etat.actions).toEqual([])
    expect(b.suivi.etat.feuille).toBe(feuille + 1)
    expect(envoiDessin(b)).toHaveLength(1)
  })

  it('apres une coupure, renvoie les morceaux que le serveur n’a pas recus', () => {
    const b = dessinateur()
    for (let i = 1; i <= 3; i++) b.suivi.dessiner(trait(i))
    vi.advanceTimersByTime(3 * PAS_DESSIN_MS)
    expect(envoiDessin(b)).toHaveLength(3)
    b.suivi.surDeconnecte()
    b.suivi.surConnecte()
    // Le serveur n'en avait recu qu'un seul
    b.snapshot({ role: 'dessinateur', dessinateur: MOI, mot: 'jet-ski', dessinCompte: 1 }, 5)
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 0, actions: [trait(1)] })
    b.ack()
    vi.advanceTimersByTime(3 * PAS_DESSIN_MS)
    const envoyes = envoiDessin(b).map((m) => (m.payload as { donnees: { id: number } }).donnees.id)
    expect(envoyes.slice(3)).toEqual([2, 3])
  })

  it('la coupure vide la file : ce qui n’est pas parti est renvoye par la reprise, pas deux fois', () => {
    const b = dessinateur()
    for (let i = 1; i <= 3; i++) b.suivi.dessiner(trait(i))
    // Un seul est parti, deux attendent
    b.suivi.surDeconnecte()
    vi.advanceTimersByTime(10 * PAS_DESSIN_MS)
    expect(envoiDessin(b)).toHaveLength(1)
  })
})

describe('SuiviPartie : les actions et leurs refus', () => {
  it('choisir un mot et deviner envoient game.action ; rien tant que la ligne est coupee', () => {
    const b = banc()
    b.snapshot()
    b.ack()
    expect(b.suivi.deviner('bateau')).toBe(true)
    expect(b.suivi.choisirMot('jet-ski')).toBe(true)
    expect(b.envoyes.slice(-2).map((m) => m.payload)).toEqual([
      { partieId: PARTIE, type: 'deviner', donnees: { texte: 'bateau' } },
      { partieId: PARTIE, type: 'choisir_mot', donnees: { mot: 'jet-ski' } },
    ])
    b.suivi.surDeconnecte()
    expect(b.suivi.deviner('bateau')).toBe(false)
  })

  it.each(['ACTION_ILLEGALE', 'PAS_DEVINEUR', 'PARTIE_TERMINEE'] as const)(
    'un refus %s est garde avec un numero neuf',
    (code) => {
      const b = banc()
      b.snapshot()
      b.ack()
      b.suivi.deviner('bateau')
      const id = b.envoyes.at(-1)?.id ?? ''
      expect(b.serveur({ type: 'error', id, code })).toBe(true)
      expect(b.suivi.etat.refus).toEqual({ n: 1, code })
      b.suivi.deviner('chat')
      b.serveur({ type: 'error', id: b.envoyes.at(-1)?.id ?? '', code })
      expect(b.suivi.etat.refus?.n).toBe(2)
    },
  )

  it('PARTIE_INTROUVABLE sur une action : game.join de nouveau', () => {
    const b = banc()
    b.snapshot()
    b.ack()
    b.suivi.deviner('bateau')
    b.serveur({ type: 'error', id: b.envoyes.at(-1)?.id ?? '', code: 'PARTIE_INTROUVABLE' })
    expect(types(b).filter((t) => t === 'game.join')).toHaveLength(2)
  })

  it('l’ack d’une action est accepte sans bruit', () => {
    const b = banc()
    b.snapshot()
    b.ack()
    b.suivi.deviner('bateau')
    expect(b.serveur({ type: 'ack', id: b.envoyes.at(-1)?.id ?? '', seq: 2 })).toBe(true)
    expect(b.suivi.etat.refus).toBeNull()
  })
})

describe('SuiviPartie : les evenements', () => {
  const resultat = (seq: number, trouve: boolean): MessageServeur => ({
    type: 'game.event',
    partieId: PARTIE,
    seq,
    evenement: { nom: 'tentative.resultat', texte: 'bateau', trouve },
  })

  it('mon resultat arrive avant la vue : il se montre tout de suite, puis la vue le remplace', () => {
    const b = banc()
    b.snapshot({}, 3)
    b.ack()
    b.serveur(resultat(4, false))
    expect(b.suivi.etat.tentativesEnAttente).toEqual([{ texte: 'bateau', trouve: false }])
    b.snapshot({ mesTentatives: [{ texte: 'bateau', trouve: false }] }, 4)
    expect(b.suivi.etat.tentativesEnAttente).toEqual([])
  })

  it('mon resultat arrive APRES la vue qui le contient : il n’est pas montre deux fois', () => {
    const b = banc()
    b.snapshot({ mesTentatives: [{ texte: 'bateau', trouve: false }] }, 4)
    b.ack()
    b.serveur(resultat(4, false))
    expect(b.suivi.etat.tentativesEnAttente).toEqual([])
  })

  it('annonce chaque resultat et chaque « a trouve », meme avec le meme seq', () => {
    const b = banc()
    b.snapshot()
    b.ack()
    b.serveur(resultat(6, true))
    b.serveur({
      type: 'game.event',
      partieId: PARTIE,
      seq: 6,
      evenement: { nom: 'joueur.a_trouve', joueur: MOI },
    })
    expect(b.suivi.etat.annonces).toEqual([
      { n: 1, nom: 'tentative.resultat', trouve: true },
      { n: 2, nom: 'joueur.a_trouve', joueur: MOI },
    ])
  })

  it('ne garde que les dernieres annonces', () => {
    const b = banc()
    b.snapshot()
    b.ack()
    for (let i = 0; i < 25; i++)
      b.serveur({
        type: 'game.event',
        partieId: PARTIE,
        seq: 10 + i,
        evenement: { nom: 'joueur.a_trouve', joueur: AUTRE },
      })
    expect(b.suivi.etat.annonces).toHaveLength(10)
    expect(b.suivi.etat.annonces.at(-1)?.n).toBe(25)
  })
})

describe('SuiviPartie : les cas limites', () => {
  it('une ligne qui refuse le message : l’action n’est pas comptee comme envoyee', () => {
    let ouverte = true
    const b = banc(true, () => ouverte)
    b.snapshot()
    b.ack()
    ouverte = false
    expect(b.suivi.deviner('bateau')).toBe(false)
    expect(b.suivi.choisirMot('jet-ski')).toBe(false)
    // Rien n'est en vol : un refus de ce message n'existe pas
    expect(b.serveur({ type: 'error', id: 'c99', code: 'ACTION_ILLEGALE' })).toBe(false)
    expect(b.suivi.etat.refus).toBeNull()
  })

  it('se coupe pendant que la partie est figee : rien ne change', () => {
    const b = banc()
    b.snapshot()
    b.ack()
    b.suivi.figer()
    b.suivi.surDeconnecte()
    expect(b.suivi.etat.statut).toBe('figee')
  })

  it('les messages d’autres types ne la concernent pas', () => {
    const b = banc()
    expect(b.serveur({ type: 'pong', id: 'c1' })).toBe(false)
    expect(
      b.serveur({
        type: 'game.event',
        partieId: '018f0000-0000-7000-8000-000000000010',
        seq: 1,
        evenement: { nom: 'joueur.a_trouve', joueur: AUTRE },
      }),
    ).toBe(false)
  })

  it('un ack ou une vue avant tout snapshot ne casse rien', () => {
    const b = banc()
    b.ack()
    expect(b.suivi.etat.statut).toBe('suivie')
    expect(b.suivi.etat.vue).toBeNull()
  })

  it('un trou ne relance pas un game.join deja en cours, ni sur une ligne coupee, ni une partie finie', () => {
    const b = banc()
    // game.join en cours (pas d'ack) : un trou n'en ajoute pas un deuxieme
    b.serveur({
      type: 'game.event',
      partieId: PARTIE,
      seq: 2,
      evenement: { nom: 'dessin.action', index: 5, action: trait(6) },
    })
    expect(types(b)).toEqual(['game.join'])
    b.snapshot()
    b.ack()
    b.suivi.surDeconnecte()
    b.serveur({
      type: 'game.event',
      partieId: PARTIE,
      seq: 3,
      evenement: { nom: 'dessin.action', index: 5, action: trait(6) },
    })
    expect(types(b)).toEqual(['game.join'])
  })

  it('un dessin qui commence apres ce qu’on a (depuis > nombre d’actions) refait game.join', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 0 })
    b.ack()
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 5, actions: [trait(6)] })
    expect(types(b)).toEqual(['game.join', 'game.join'])
  })

  it('un dessin qui contredit le notre sans partir de zero refait game.join', () => {
    const b = banc()
    b.snapshot({ dessinCompte: 2 })
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 0, actions: [trait(1), trait(2)] })
    b.ack()
    b.serveur({ type: 'game.dessin', partieId: PARTIE, depuis: 1, actions: [trait(9), trait(10)] })
    expect(types(b)).toEqual(['game.join', 'game.join'])
  })

  it('une erreur de forme au game.join (REQUETE_INVALIDE) n’abandonne pas la partie', () => {
    const b = banc()
    b.serveur({ type: 'error', id: 'c1', code: 'REQUETE_INVALIDE' })
    expect(b.suivi.etat.statut).toBe('attente')
    const c = banc()
    c.serveur({ type: 'error', id: 'c1', code: 'PAS_DANS_LA_SALLE' })
    expect(c.suivi.etat.statut).toBe('perdue')
  })

  it('un refus de dessin quand le serveur a autant de morceaux que nous : la feuille reste', () => {
    const b = banc()
    b.snapshot({ role: 'dessinateur', dessinateur: MOI, mot: 'jet-ski' })
    b.ack()
    b.suivi.dessiner(trait(1))
    const id = b.envoyes.at(-1)?.id ?? ''
    b.serveur({ type: 'error', id, code: 'ACTION_ILLEGALE' })
    const feuille = b.suivi.etat.feuille
    // Le serveur a bien recu ce morceau (une autre cause de refus) : rien a retirer
    b.snapshot({ role: 'dessinateur', dessinateur: MOI, mot: 'jet-ski', dessinCompte: 1 }, 3)
    b.ack()
    expect(b.suivi.etat.actions).toEqual([trait(1)])
    expect(b.suivi.etat.feuille).toBe(feuille)
  })

  it('une feuille refusee efface aussi ce qui attendait d’etre envoye : plus rien ne part ensuite', () => {
    const b = banc()
    b.snapshot({ role: 'dessinateur', dessinateur: MOI, mot: 'jet-ski' })
    b.ack()
    for (let i = 1; i <= 3; i++) b.suivi.dessiner(trait(i))
    const premier = b.envoyes.at(-1)?.id ?? ''
    b.serveur({ type: 'error', id: premier, code: 'ACTION_ILLEGALE' })
    b.snapshot({ role: 'dessinateur', dessinateur: MOI, mot: 'jet-ski', dessinCompte: 0 }, 4)
    b.ack()
    const avant = b.envoyes.length
    vi.advanceTimersByTime(10 * PAS_DESSIN_MS)
    expect(b.envoyes).toHaveLength(avant)
    expect(b.suivi.etat.actions).toEqual([])
  })
})
