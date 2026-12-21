import { actionValide, type Action } from '../dessin'
import { estEntier, estIdMembre, estIdPartie, estObjet, estTexte, type Objet } from './lecture'

// Les messages de partie (`game.*`) de « Dessine des mots », du cote du front : leurs types, leur ecriture (client vers
// serveur) et leur lecture (serveur vers client). La source de verite est api/realtime/protocole.md (section « Parties ») et
// les schemas `game.*.json` / `games/dessine-des-mots/` : ce module ne fait que les nommer, il n'a ni connexion ni etat.

export type PhaseJeu = 'choix' | 'dessin' | 'revelation' | 'fin'
export type RoleJeu = 'dessinateur' | 'devineur' | 'spectateur'

export interface JoueurDeLaVue {
  readonly id: string
  readonly points: number
  /** A trouve le mot de cette manche (sans dire quand ni lequel). */
  readonly aTrouve: boolean
}

export interface Tentative {
  readonly texte: string
  readonly trouve: boolean
}

/**
 * La vue de la partie pour CE membre (schema `vue.json`) : tout ce qu'il a le droit de savoir, et rien de plus. Le mot n'y est
 * que pour le dessinateur pendant `dessin` et pour tous a la `revelation` ; les propositions que pour le dessinateur pendant le
 * `choix`. Le client n'a donc jamais a cacher quoi que ce soit : il montre ce qu'il recoit.
 */
export interface VueJeu {
  readonly role: RoleJeu
  readonly phase: PhaseJeu
  readonly manche: number
  readonly manches: number
  /** Identifiant public du dessinateur de la manche, `null` quand il n'y en a plus (fin). */
  readonly dessinateur: string | null
  /** Fin de la phase, en ms depuis 1970 a l'heure du SERVEUR ; `null` quand la partie est finie. */
  readonly echeanceMs: number | null
  readonly joueurs: readonly JoueurDeLaVue[]
  readonly propositions: readonly string[] | null
  readonly mot: string | null
  /** Un `_` par lettre, le trait d'union a sa place. */
  readonly indice: string | null
  /** Nombre d'actions de dessin de la manche en cours. */
  readonly dessinCompte: number
  readonly mesTentatives: readonly Tentative[]
  /** Points gagnes a la manche qui vient de finir, par membre (a la revelation seulement). */
  readonly points: Readonly<Record<string, number>> | null
  readonly classement: readonly { readonly joueur: string; readonly points: number }[] | null
}

export type EvenementPartie =
  | { readonly nom: 'dessin.action'; readonly index: number; readonly action: Action }
  | { readonly nom: 'tentative.resultat'; readonly texte: string; readonly trouve: boolean }
  | { readonly nom: 'joueur.a_trouve'; readonly joueur: string }

export type MessagePartieServeur =
  | {
      readonly type: 'game.snapshot'
      readonly partieId: string
      readonly seq: number
      readonly heureServeurMs: number
      readonly vue: VueJeu
    }
  | {
      readonly type: 'game.dessin'
      readonly partieId: string
      readonly depuis: number
      readonly actions: readonly Action[]
    }
  | {
      readonly type: 'game.event'
      readonly partieId: string
      readonly seq: number
      readonly evenement: EvenementPartie
    }

// -------------------------------------------------------------------------------------------------- client vers serveur

/** Ce que le joueur peut faire dans la partie (`game.action`, champ `type`). */
export type ActionDeJeu =
  | { readonly type: 'choisir_mot'; readonly donnees: { readonly mot: string } }
  | { readonly type: 'deviner'; readonly donnees: { readonly texte: string } }
  | { readonly type: 'dessiner'; readonly donnees: Action }

export const messageSuivrePartie = (id: string, partieId: string) =>
  ({ v: 1, type: 'game.join', id, payload: { partieId } }) as const

export const messageQuitterPartie = (id: string, partieId: string) =>
  ({ v: 1, type: 'game.leave', id, payload: { partieId } }) as const

export const messageActionDePartie = (id: string, partieId: string, action: ActionDeJeu) =>
  ({
    v: 1,
    type: 'game.action',
    id,
    payload: { partieId, type: action.type, donnees: action.donnees },
  }) as const

// -------------------------------------------------------------------------------------------------- serveur vers client

const estEntierBorne = (valeur: unknown, max: number): valeur is number =>
  estEntier(valeur) && valeur <= max

function lireTexteBorne(valeur: unknown, max: number): string | null {
  return estTexte(valeur) && valeur.length >= 1 && valeur.length <= max ? valeur : null
}

/** Une action de dessin, reconstruite champ par champ (un champ en trop est jete) ; `null` si le moteur ne saurait pas la rejouer. */
export function lireActionDessin(valeur: unknown): Action | null {
  if (!actionValide(valeur)) return null
  switch (valeur.op) {
    case 'annuler':
      return { op: 'annuler' }
    case 'remplir':
      return { op: 'remplir', x: valeur.x, y: valeur.y, couleur: valeur.couleur }
    case 'forme':
      return {
        op: 'forme',
        forme: valeur.forme,
        x0: valeur.x0,
        y0: valeur.y0,
        x1: valeur.x1,
        y1: valeur.y1,
        couleur: valeur.couleur,
        epaisseur: valeur.epaisseur,
        plein: valeur.plein,
      }
    case 'trait':
      return {
        op: 'trait',
        id: valeur.id,
        couleur: valeur.couleur,
        epaisseur: valeur.epaisseur,
        points: valeur.points.map((point) => [point[0], point[1]] as const),
        fin: valeur.fin,
      }
  }
}

function lireListe<T>(
  valeur: unknown,
  max: number,
  lire: (element: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(valeur) || valeur.length > max) return null
  const lus: T[] = []
  for (const element of valeur) {
    const lu = lire(element)
    if (lu === null) return null
    lus.push(lu)
  }
  return lus
}

function lireJoueurDeLaVue(valeur: unknown): JoueurDeLaVue | null {
  if (!estObjet(valeur)) return null
  const { id, points, aTrouve } = valeur
  if (!estIdMembre(id) || !estEntierBorne(points, 1_000_000) || typeof aTrouve !== 'boolean')
    return null
  return { id, points, aTrouve }
}

function lireTentative(valeur: unknown): Tentative | null {
  if (!estObjet(valeur)) return null
  const texte = lireTexteBorne(valeur.texte, 60)
  if (texte === null || typeof valeur.trouve !== 'boolean') return null
  return { texte, trouve: valeur.trouve }
}

function lirePoints(valeur: unknown): Record<string, number> | null | undefined {
  if (valeur === null) return null
  if (!estObjet(valeur)) return undefined
  const lus: Record<string, number> = {}
  for (const [membre, points] of Object.entries(valeur)) {
    if (!estIdMembre(membre) || !estEntierBorne(points, 1_000_000)) return undefined
    lus[membre] = points
  }
  return lus
}

const PHASES: readonly string[] = ['choix', 'dessin', 'revelation', 'fin']
const ROLES: readonly string[] = ['dessinateur', 'devineur', 'spectateur']

/**
 * La vue, reconstruite champ par champ : un champ que le serveur enverrait en plus n'y entre jamais. En particulier le MOT et les
 * trois propositions : meme si le serveur les envoyait a la mauvaise personne ou a la mauvaise phase (un bogue de son cote), ils
 * ne sont gardes que la ou le protocole les promet — le mot au dessinateur pendant `dessin` et a tous a la `revelation`, les
 * propositions au dessinateur pendant le `choix` — et ne peuvent donc pas atteindre l'ecran d'un devineur.
 */
export function lireVue(valeur: unknown): VueJeu | null {
  if (!estObjet(valeur)) return null
  const v = valeur
  if (!estTexte(v.role) || !ROLES.includes(v.role)) return null
  if (!estTexte(v.phase) || !PHASES.includes(v.phase)) return null
  if (!estEntierBorne(v.manche, 8) || !estEntierBorne(v.manches, 8) || v.manches < 1) return null
  if (!(v.dessinateur === null || estIdMembre(v.dessinateur))) return null
  if (!(v.echeanceMs === null || estEntier(v.echeanceMs))) return null
  const joueurs = lireListe(v.joueurs, 8, lireJoueurDeLaVue)
  if (joueurs === null) return null
  let propositions: string[] | null = null
  if (v.propositions !== null) {
    const lues = lireListe(v.propositions, 3, (mot) => lireTexteBorne(mot, 80))
    if (lues === null || lues.length !== 3) return null
    if (v.role === 'dessinateur' && v.phase === 'choix') propositions = lues
  }
  let mot: string | null = null
  if (v.mot !== null) {
    const lu = lireTexteBorne(v.mot, 80)
    if (lu === null) return null
    if (v.phase === 'revelation' || (v.role === 'dessinateur' && v.phase === 'dessin')) mot = lu
  }
  if (!(v.indice === null || (estTexte(v.indice) && /^[_-]{1,80}$/.test(v.indice)))) return null
  if (!estEntierBorne(v.dessinCompte, 400)) return null
  const tentatives = lireListe(v.mesTentatives, 100, lireTentative)
  if (tentatives === null) return null
  const points = lirePoints(v.points)
  if (points === undefined) return null
  let classement: { joueur: string; points: number }[] | null = null
  if (v.classement !== null) {
    classement = lireListe(v.classement, 8, (ligne) => {
      if (
        !estObjet(ligne) ||
        !estIdMembre(ligne.joueur) ||
        !estEntierBorne(ligne.points, 1_000_000)
      )
        return null
      return { joueur: ligne.joueur, points: ligne.points }
    })
    if (classement === null) return null
  }
  return {
    role: v.role as RoleJeu,
    phase: v.phase as PhaseJeu,
    manche: v.manche,
    manches: v.manches,
    dessinateur: v.dessinateur,
    echeanceMs: v.echeanceMs,
    joueurs,
    propositions,
    mot,
    indice: v.indice,
    dessinCompte: v.dessinCompte,
    mesTentatives: tentatives,
    points,
    classement,
  }
}

function lireEvenementDePartie(nom: unknown, donnees: unknown): EvenementPartie | null {
  if (!estObjet(donnees)) return null
  if (nom === 'dessin.action') {
    const action = lireActionDessin(donnees.action)
    if (!estEntierBorne(donnees.index, 399) || action === null) return null
    return { nom, index: donnees.index, action }
  }
  if (nom === 'tentative.resultat') {
    const texte = lireTexteBorne(donnees.texte, 60)
    if (texte === null || typeof donnees.trouve !== 'boolean') return null
    return { nom, texte, trouve: donnees.trouve }
  }
  if (nom === 'joueur.a_trouve') {
    if (!estIdMembre(donnees.joueur)) return null
    return { nom, joueur: donnees.joueur }
  }
  return null
}

/**
 * Lit un message de partie ; `undefined` si `type` n'en est pas un (a lire ailleurs), `null` s'il est invalide (a ignorer).
 * `message` est l'enveloppe deja lue (objet), `charge` son `payload`.
 */
export function lireMessagePartie(
  type: string,
  message: Objet,
  charge: unknown,
): MessagePartieServeur | null | undefined {
  switch (type) {
    case 'game.snapshot': {
      if (!estObjet(charge) || !estIdPartie(charge.partieId)) return null
      if (charge.jeu !== 'dessine-des-mots') return null
      if (!estEntier(charge.seq) || !estEntier(charge.heureServeurMs)) return null
      const vue = lireVue(charge.vue)
      if (vue === null) return null
      return {
        type,
        partieId: charge.partieId,
        seq: charge.seq,
        heureServeurMs: charge.heureServeurMs,
        vue,
      }
    }
    case 'game.dessin': {
      if (!estObjet(charge) || !estIdPartie(charge.partieId)) return null
      if (!estEntierBorne(charge.depuis, 399)) return null
      const actions = lireListe(charge.actions, 400, lireActionDessin)
      if (actions === null || actions.length < 1) return null
      return { type, partieId: charge.partieId, depuis: charge.depuis, actions }
    }
    case 'game.event': {
      if (!estObjet(charge) || !estIdPartie(charge.partieId) || !estEntier(message.seq)) return null
      const evenement = lireEvenementDePartie(charge.nom, charge.donnees)
      if (evenement === null) return null
      return { type, partieId: charge.partieId, seq: message.seq, evenement }
    }
    default:
      return undefined
  }
}
