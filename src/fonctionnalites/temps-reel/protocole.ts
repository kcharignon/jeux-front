import type { JoueurDansSalle, Salle } from '../../api/types'

// Le protocole temps reel v1, du cote du front (la source de verite est api/realtime/protocole.md, copie figee de celle du back).
// Ce module ne fait rien d'autre que nommer les messages, les ecrire (client vers serveur) et lire ceux du serveur : aucune
// connexion, aucun etat.

export const VERSION = 1

// ---------------------------------------------------------------------------------------------------------- fermetures

/** Codes de fermeture de la plage 4000-4999 (api/realtime/protocole.md). */
export const FERMETURE = {
  arretServeur: 1001,
  tropGros: 1009,
  ticketInvalide: 4001,
  versionNonSupportee: 4002,
  tropDeConnexions: 4003,
  helloAttendu: 4004,
  messageInvalide: 4005,
  tropDeRequetes: 4006,
  silence: 4008,
} as const

// ----------------------------------------------------------------------------------------------- client vers serveur

export interface MessageClient {
  readonly v: 1
  readonly type: 'hello' | 'room.join' | 'room.leave' | 'ping'
  readonly id?: string
  readonly payload: Readonly<Record<string, unknown>>
}

export const messageHello = (ticket: string): MessageClient => ({
  v: VERSION,
  type: 'hello',
  payload: { ticket },
})

/** `seq` : le dernier evenement connu ; absent, le serveur envoie toujours un instantane. */
export const messageRejoindre = (id: string, code: string, seq?: number): MessageClient => ({
  v: VERSION,
  type: 'room.join',
  id,
  payload: seq === undefined ? { code } : { code, seq },
})

export const messageQuitterSuivi = (id: string, code: string): MessageClient => ({
  v: VERSION,
  type: 'room.leave',
  id,
  payload: { code },
})

export const messagePing = (id: string): MessageClient => ({
  v: VERSION,
  type: 'ping',
  id,
  payload: {},
})

// ----------------------------------------------------------------------------------------------- serveur vers client

export type CodeErreurTempsReel =
  | 'REQUETE_INVALIDE'
  | 'PAS_DANS_LA_SALLE'
  | 'SALLE_INTROUVABLE'
  | 'TROP_DE_REQUETES'
  | 'VERSION_NON_SUPPORTEE'
  // Reponses aux messages de partie (`game.*`, JF-007) : listes ici pour que le lecteur les accepte.
  | 'PARTIE_INTROUVABLE'
  | 'ACTION_ILLEGALE'
  | 'PAS_DEVINEUR'
  | 'PARTIE_TERMINEE'
  | 'ERREUR_INTERNE'

const CODES_ERREUR_TEMPS_REEL: readonly string[] = [
  'REQUETE_INVALIDE',
  'PAS_DANS_LA_SALLE',
  'SALLE_INTROUVABLE',
  'TROP_DE_REQUETES',
  'VERSION_NON_SUPPORTEE',
  'PARTIE_INTROUVABLE',
  'ACTION_ILLEGALE',
  'PAS_DEVINEUR',
  'PARTIE_TERMINEE',
  'ERREUR_INTERNE',
] satisfies CodeErreurTempsReel[]

/** Un changement de salle, tel que le journal le rejoue (`room.event`). */
export type EvenementSalle =
  | {
      readonly nom: 'membre.arrive'
      readonly membre: { readonly id: string; readonly pseudo: string; readonly estHote: boolean }
    }
  | {
      readonly nom: 'membre.parti'
      readonly membreId: string
      /** Le successeur si le partant etait l'hote, sinon `null`. */
      readonly nouvelHoteId: string | null
    }
  | { readonly nom: 'membre.renomme'; readonly membreId: string; readonly pseudo: string }
  | { readonly nom: 'partie.lancee'; readonly jeu: string; readonly partieId: string }
  /** La partie est finie : la salle est libre (`Salle.partie` redevient `null`). */
  | { readonly nom: 'partie.terminee'; readonly partieId: string }

export interface Accueil {
  readonly version: 1
  readonly heureServeur: string
  readonly pingSecondes: number
  readonly silenceMaxSecondes: number
}

export type MessageServeur =
  | { readonly type: 'welcome'; readonly accueil: Accueil }
  | {
      readonly type: 'room.snapshot'
      readonly salle: Salle
      readonly presents: readonly string[]
    }
  | {
      readonly type: 'room.event'
      readonly seq: number
      readonly code: string
      readonly evenement: EvenementSalle
    }
  | { readonly type: 'room.presence'; readonly code: string; readonly presents: readonly string[] }
  | { readonly type: 'ack'; readonly id: string; readonly seq: number | null }
  | { readonly type: 'error'; readonly id: string | null; readonly code: CodeErreurTempsReel }
  | { readonly type: 'pong'; readonly id: string }
  | { readonly type: 'server.shutdown'; readonly reconnexionDans: number }
  /** Un type que ce client ne connait pas : compatible (protocole, regle 10), il est ignore. */
  | { readonly type: 'inconnu' }

// ------------------------------------------------------------------------------------------------------ validation legere

type Objet = Record<string, unknown>
const estObjet = (valeur: unknown): valeur is Objet =>
  typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur)
const estTexte = (valeur: unknown): valeur is string => typeof valeur === 'string'
const estEntier = (valeur: unknown): valeur is number =>
  typeof valeur === 'number' && Number.isSafeInteger(valeur) && valeur >= 0
/** Identifiant PUBLIC d'un membre : 8 caracteres de l'alphabet des codes (jamais l'uuid d'un joueur, qui n'y entre pas). */
const estIdMembre = (valeur: unknown): valeur is string =>
  typeof valeur === 'string' && /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/.test(valeur)
/** Code de salle : 6 caracteres de l'alphabet des codes. */
const estCodeSalle = (valeur: unknown): valeur is string =>
  typeof valeur === 'string' && /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/.test(valeur)
const estListeDIds = (valeur: unknown): valeur is string[] =>
  Array.isArray(valeur) && valeur.every(estIdMembre)

function lireMembre(valeur: unknown): JoueurDansSalle | null {
  if (!estObjet(valeur)) return null
  const { id, pseudo, estHote, estMoi } = valeur
  if (!estIdMembre(id) || !estTexte(pseudo)) return null
  if (typeof estHote !== 'boolean' || typeof estMoi !== 'boolean') return null
  return { id, pseudo, estHote, estMoi }
}

/** La salle, reconstruite champ par champ : ce que le serveur enverrait en plus n'entre jamais dans l'etat. */
function lireSalle(valeur: unknown): Salle | null {
  if (!estObjet(valeur)) return null
  const { code, capacite, expireLe, seq, joueurs, partie } = valeur
  if (!estCodeSalle(code) || !estEntier(capacite) || !estTexte(expireLe) || !estEntier(seq))
    return null
  if (!Array.isArray(joueurs)) return null
  const membres = joueurs.map(lireMembre)
  if (membres.some((membre) => membre === null)) return null
  let enCours: Salle['partie'] = null
  if (partie !== null) {
    if (!estObjet(partie) || !estTexte(partie.jeu) || !estTexte(partie.id)) return null
    enCours = { jeu: partie.jeu, id: partie.id }
  }
  return {
    code,
    capacite,
    expireLe,
    seq,
    joueurs: membres as JoueurDansSalle[],
    partie: enCours,
  }
}

function lireEvenement(nom: unknown, donnees: unknown): EvenementSalle | null {
  if (!estObjet(donnees)) return null
  if (nom === 'membre.arrive') {
    const membre = donnees.membre
    if (!estObjet(membre)) return null
    const { id, pseudo, estHote } = membre
    if (!estIdMembre(id) || !estTexte(pseudo) || typeof estHote !== 'boolean') return null
    return { nom, membre: { id, pseudo, estHote } }
  }
  if (nom === 'membre.parti') {
    const { membreId, nouvelHoteId } = donnees
    if (!estIdMembre(membreId) || !(nouvelHoteId === null || estIdMembre(nouvelHoteId))) return null
    return { nom, membreId, nouvelHoteId }
  }
  if (nom === 'membre.renomme') {
    const { membreId, pseudo } = donnees
    if (!estIdMembre(membreId) || !estTexte(pseudo)) return null
    return { nom, membreId, pseudo }
  }
  if (nom === 'partie.lancee') {
    const { jeu, partieId } = donnees
    if (!estTexte(jeu) || !estTexte(partieId)) return null
    return { nom, jeu, partieId }
  }
  if (nom === 'partie.terminee') {
    const { partieId } = donnees
    if (!estTexte(partieId)) return null
    return { nom, partieId }
  }
  return null
}

/**
 * Lit une trame texte du serveur. Rend `null` si elle est illisible ou invalide (a ignorer : un message du serveur ne doit
 * jamais faire planter le client), `{ type: 'inconnu' }` pour un type que ce client ne connait pas. La validation est LEGERE :
 * elle verifie ce dont le client se sert et reconstruit chaque objet champ par champ (un champ en trop est jete, il
 * n'entre jamais dans l'etat) ; les schemas complets sont rejoues par les tests (api/realtime).
 */
export function lireMessageServeur(trame: unknown): MessageServeur | null {
  if (typeof trame !== 'string') return null
  let message: unknown
  try {
    message = JSON.parse(trame)
  } catch {
    return null
  }
  if (!estObjet(message) || message.v !== VERSION || !estTexte(message.type)) return null
  const charge = message.payload
  const id = message.id

  switch (message.type) {
    case 'welcome': {
      if (!estObjet(charge)) return null
      const { version, heureServeur, pingSecondes, silenceMaxSecondes } = charge
      if (version !== VERSION || !estTexte(heureServeur)) return null
      if (!estEntier(pingSecondes) || pingSecondes < 1) return null
      if (!estEntier(silenceMaxSecondes) || silenceMaxSecondes < 1) return null
      return {
        type: 'welcome',
        accueil: { version, heureServeur, pingSecondes, silenceMaxSecondes },
      }
    }
    case 'room.snapshot': {
      if (!estObjet(charge)) return null
      const salle = lireSalle(charge.salle)
      if (salle === null || !estListeDIds(charge.presents)) return null
      return { type: 'room.snapshot', salle, presents: charge.presents }
    }
    case 'room.event': {
      if (!estObjet(charge) || !estEntier(message.seq) || !estCodeSalle(charge.code)) return null
      const evenement = lireEvenement(charge.nom, charge.donnees)
      if (evenement === null) return null
      return { type: 'room.event', seq: message.seq, code: charge.code, evenement }
    }
    case 'room.presence': {
      if (!estObjet(charge) || !estCodeSalle(charge.code) || !estListeDIds(charge.presents))
        return null
      return { type: 'room.presence', code: charge.code, presents: charge.presents }
    }
    case 'ack': {
      if (!estTexte(id) || !estObjet(charge)) return null
      const seq = charge.seq
      if (seq !== undefined && !estEntier(seq)) return null
      return { type: 'ack', id, seq: seq ?? null }
    }
    case 'error': {
      if (!estObjet(charge) || !estTexte(charge.code)) return null
      if (!CODES_ERREUR_TEMPS_REEL.includes(charge.code)) return null
      return {
        type: 'error',
        id: estTexte(id) ? id : null,
        code: charge.code as CodeErreurTempsReel,
      }
    }
    case 'pong':
      return estTexte(id) ? { type: 'pong', id } : null
    case 'server.shutdown': {
      if (!estObjet(charge) || !estEntier(charge.reconnexionDans) || charge.reconnexionDans < 1)
        return null
      return { type: 'server.shutdown', reconnexionDans: charge.reconnexionDans }
    }
    default:
      return { type: 'inconnu' }
  }
}
