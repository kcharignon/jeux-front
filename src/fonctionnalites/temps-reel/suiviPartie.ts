import type { Action } from '../dessin'
import type { CodeErreurTempsReel, MessageClient, MessageServeur } from './protocole'
import {
  messageActionDePartie,
  messageQuitterPartie,
  messageSuivrePartie,
  type ActionDeJeu,
  type Tentative,
  type VueJeu,
} from './protocolePartie'

// Suivre UNE partie de « Dessine des mots » sur la connexion de la salle (api/realtime/protocole.md, section « Parties »).
// Logique pure (aucun Vue, aucun Pinia, aucune connexion : on lui prete un `lien`) ; le store de la salle la regarde.
//
// Les regles, une par une :
//  1. La VUE est la verite : chaque `game.snapshot` REMPLACE ce que l'on sait de la partie. Les evenements n'illustrent que.
//  2. Le DESSIN n'est pas dans la vue : `game.dessin` (depuis, actions) a la jonction, puis `game.event` `dessin.action`
//     {index, action}. Une action n'est ajoutee que si son `index` est le nombre d'actions deja recues ; sinon (un trou), ou si
//     la vue annonce un autre nombre d'actions hors changement de manche, on refait `game.join`.
//  3. Le TEMPS est regle sur le serveur : `echeanceMs - heureServeurMs`, puis decompte local. A zero on attend le snapshot.
//  4. REPRISE : a chaque (re)connexion, `game.join` ; la reponse (snapshot, dessin, ack) remet tout sans geste du joueur.

export type StatutPartie =
  /** `game.join` envoye, la vue n'est pas encore arrivee. */
  | 'attente'
  /** Suivie en direct, a jour. */
  | 'suivie'
  /** La ligne est coupee : on montre le dernier etat connu, et la reprise est automatique. */
  | 'coupee'
  /** La partie est finie (la salle est libre) : plus rien a suivre, la derniere vue reste affichee (classement). */
  | 'figee'
  /** Le serveur dit que cette partie n'existe plus ou n'est plus suivable. */
  | 'perdue'

export type AnnoncePartie =
  | { readonly n: number; readonly nom: 'joueur.a_trouve'; readonly joueur: string }
  | { readonly n: number; readonly nom: 'tentative.resultat'; readonly trouve: boolean }

export interface EtatPartie {
  readonly partieId: string
  readonly statut: StatutPartie
  /** La vue du joueur, `null` tant qu'aucun snapshot n'est arrive. */
  readonly vue: VueJeu | null
  /** Heure LOCALE (Date.now) a laquelle la phase finit d'apres le serveur ; `null` sans echeance. */
  readonly finLocaleMs: number | null
  /** Le dessin de la manche, dans l'ordre (rejoue par le moteur). */
  readonly actions: readonly Action[]
  /** Change quand le dessin est REMPLACE (autre manche, reprise differente) : la cle de la zone de dessin. */
  readonly feuille: number
  /** Mes tentatives que le serveur a jugees mais que la vue ne montre pas encore. */
  readonly tentativesEnAttente: readonly Tentative[]
  /** Ce qui vient d'arriver et qui s'annonce (lecteur d'ecran) : les dernieres, la plus recente en dernier. */
  readonly annonces: readonly AnnoncePartie[]
  /** La derniere action que le serveur a refusee (`n` change a chaque refus). */
  readonly refus: { readonly n: number; readonly code: CodeErreurTempsReel } | null
}

/** Ce dont la partie a besoin de la connexion : envoyer, et un identifiant d'intention neuf. */
export interface LienPartie {
  envoyer(message: MessageClient): boolean
  nouvelId(): string
}

/** Debit du dessin : au plus 10 morceaux par seconde (le serveur en accepte 12 ; la connexion, 20 messages par seconde). */
export const PAS_DESSIN_MS = 100
/** Un refus passager du serveur au `game.join` : on redemande apres ce delai. */
export const RELANCE_PARTIE_MS = 3000
/** Reprises de suite sans que le nombre d'actions concorde : au-dela, on garde ce que l'on a au lieu de boucler. */
export const RESYNCS_MAX = 3
const ANNONCES_GARDEES = 10

export class SuiviPartie {
  private etatCourant: EtatPartie
  private idJoin: string | null = null
  /** Les intentions envoyees et pas encore accusees : `id` -> ce qu'elles etaient. */
  private readonly enVol = new Map<string, ActionDeJeu['type']>()
  private connecte = false
  private termine = false
  private compteurAnnonces = 0
  private compteurRefus = 0
  private seqVue = -1
  private resyncs = 0
  /** Le serveur a refuse un morceau de dessin : au prochain `game.join`, sa feuille remplace la notre. */
  private repartirDuServeur = false
  private readonly file: Action[] = []
  private dernierEnvoiDessin = Number.NEGATIVE_INFINITY
  private minuteurFile: ReturnType<typeof setTimeout> | undefined
  private minuteurRelance: ReturnType<typeof setTimeout> | undefined

  constructor(
    partieId: string,
    private readonly lien: LienPartie,
    private readonly surChangement: (etat: EtatPartie) => void,
    private readonly maintenant: () => number = Date.now,
  ) {
    this.etatCourant = {
      partieId,
      statut: 'attente',
      vue: null,
      finLocaleMs: null,
      actions: [],
      feuille: 0,
      tentativesEnAttente: [],
      annonces: [],
      refus: null,
    }
  }

  get etat(): EtatPartie {
    return this.etatCourant
  }

  get partieId(): string {
    return this.etatCourant.partieId
  }

  // ------------------------------------------------------------------------------------------------------- connexion

  /** La connexion est ouverte (premiere fois ou reprise) : on (re)joint la partie. */
  surConnecte(): void {
    this.connecte = true
    this.resyncs = 0
    if (this.termine) return
    this.joindre()
  }

  /** La ligne est coupee : on garde ce que l'on sait, la reprise se fera toute seule. */
  surDeconnecte(): void {
    this.connecte = false
    this.idJoin = null
    this.enVol.clear()
    this.file.length = 0
    clearTimeout(this.minuteurFile)
    this.minuteurFile = undefined
    clearTimeout(this.minuteurRelance)
    if (!this.termine) this.changer({ statut: 'coupee' })
  }

  private joindre(): void {
    const id = this.lien.nouvelId()
    this.idJoin = id
    this.lien.envoyer(messageSuivrePartie(id, this.partieId))
    if (this.etatCourant.statut !== 'suivie') this.changer({ statut: 'attente' })
  }

  /** Un trou, un autre nombre d'actions que celui de la vue : on repart de la vue entiere (`game.join`), sans boucler. */
  private resynchroniser(): void {
    if (this.termine || !this.connecte || this.idJoin !== null) return
    if (this.resyncs >= RESYNCS_MAX) return
    this.resyncs += 1
    this.joindre()
  }

  /** On ne suit plus la partie (on quitte l'ecran) : le serveur n'a plus a nous envoyer quoi que ce soit. */
  quitter(): void {
    this.arreter()
    if (
      this.connecte &&
      this.etatCourant.statut !== 'figee' &&
      this.etatCourant.statut !== 'perdue'
    )
      this.lien.envoyer(messageQuitterPartie(this.lien.nouvelId(), this.partieId))
    this.connecte = false
  }

  /** La partie est finie et la salle est libre : plus rien a suivre, mais la derniere vue (le classement) reste montree. */
  figer(): void {
    this.arreter()
    this.termine = true
    this.changer({ statut: 'figee' })
  }

  private arreter(): void {
    this.termine = true
    this.idJoin = null
    this.enVol.clear()
    this.file.length = 0
    clearTimeout(this.minuteurFile)
    clearTimeout(this.minuteurRelance)
    this.minuteurFile = undefined
  }

  // -------------------------------------------------------------------------------------------------------- messages

  /** Rend vrai quand le message concernait cette partie (le reste est a la salle). */
  surMessage(message: MessageServeur): boolean {
    if (this.termine) return false
    switch (message.type) {
      case 'game.snapshot':
        if (message.partieId !== this.partieId) return false
        this.surSnapshot(message.vue, message.seq, message.heureServeurMs)
        return true
      case 'game.dessin':
        if (message.partieId !== this.partieId) return false
        this.surDessin(message.depuis, message.actions)
        return true
      case 'game.event':
        if (message.partieId !== this.partieId) return false
        this.surEvenement(message)
        return true
      case 'ack':
        return this.surAck(message.id)
      case 'error':
        return message.id !== null && this.surErreur(message.id, message.code)
      default:
        return false
    }
  }

  private surSnapshot(vue: VueJeu, seq: number, heureServeurMs: number): void {
    const avant = this.etatCourant
    const autreManche = avant.vue !== null && avant.vue.manche !== vue.manche
    this.seqVue = seq
    // Echeance du serveur ramenee sur l'horloge de l'appareil : jamais l'horloge du telephone seule.
    const restant = vue.echeanceMs === null ? null : Math.max(0, vue.echeanceMs - heureServeurMs)
    this.changer({
      vue,
      finLocaleMs: restant === null ? null : this.maintenant() + restant,
      // La vue est la verite : ce qu'elle dit remplace les retours en attente.
      tentativesEnAttente: [],
      ...(autreManche ? { actions: [], feuille: avant.feuille + 1 } : {}),
    })
    if (autreManche) {
      this.file.length = 0
      clearTimeout(this.minuteurFile)
      this.minuteurFile = undefined
    }
    if (this.idJoin === null) this.verifierLeNombreDActions()
  }

  /** `vue.dessinCompte` doit etre le nombre d'actions que l'on a ; sinon on repart de la vue entiere. */
  private verifierLeNombreDActions(): void {
    const { vue, actions } = this.etatCourant
    if (vue === null) return
    if (vue.dessinCompte === actions.length) {
      this.resyncs = 0
      return
    }
    // Le dessinateur dessine plus vite que le serveur ne repond : ses actions en vol sont deja chez lui.
    if (vue.role === 'dessinateur' && vue.phase === 'dessin' && actions.length > vue.dessinCompte)
      return
    this.resynchroniser()
  }

  /**
   * La reprise du DESSINATEUR : la feuille du serveur est la verite. S'il avait des morceaux que le serveur n'a pas (la ligne
   * s'est coupee en route) il les renvoie ; si le serveur en a refuse un, c'est la feuille du serveur qui remplace la sienne.
   */
  private rattraperLeDessin(): void {
    const { vue, actions } = this.etatCourant
    if (vue === null) return
    if (this.repartirDuServeur) {
      this.repartirDuServeur = false
      if (actions.length > vue.dessinCompte) {
        this.file.length = 0
        this.changer({
          actions: actions.slice(0, vue.dessinCompte),
          feuille: this.etatCourant.feuille + 1,
        })
      }
    } else if (
      vue.role === 'dessinateur' &&
      vue.phase === 'dessin' &&
      actions.length > vue.dessinCompte
    ) {
      this.file.length = 0
      this.file.push(...actions.slice(vue.dessinCompte))
      this.viderLaFile()
    }
  }

  private surDessin(depuis: number, recues: readonly Action[]): void {
    const { actions } = this.etatCourant
    if (depuis > actions.length) return this.resynchroniser()
    // Le chevauchement doit etre le meme dessin ; sinon le serveur a raison, on repart de lui.
    const chevauchement = actions.length - depuis
    const identique =
      !this.repartirDuServeur &&
      recues.slice(0, chevauchement).every((action, i) => memeAction(action, actions[depuis + i]))
    if (identique) {
      const suite = recues.slice(chevauchement)
      if (suite.length > 0) this.changer({ actions: [...actions, ...suite] })
    } else if (depuis === 0) {
      this.changer({ actions: [...recues], feuille: this.etatCourant.feuille + 1 })
    } else {
      this.resynchroniser()
    }
  }

  private surEvenement(message: Extract<MessageServeur, { type: 'game.event' }>): void {
    const { evenement } = message
    if (evenement.nom === 'dessin.action') {
      const { actions } = this.etatCourant
      // Un index deja recu : l'echo de ce que le dessinateur a dessine lui-meme (ou un doublon), rien a faire.
      if (evenement.index < actions.length) return
      if (evenement.index > actions.length) return this.resynchroniser()
      this.changer({ actions: [...actions, evenement.action] })
      return
    }
    // Un resultat et un « a trouve » peuvent porter le meme `seq` (une seule action les produit) : chacun est dit.
    this.compteurAnnonces += 1
    const n = this.compteurAnnonces
    if (evenement.nom === 'joueur.a_trouve') {
      this.changer({
        annonces: this.garderAnnonce({ n, nom: evenement.nom, joueur: evenement.joueur }),
      })
      return
    }
    // Mon propre resultat : s'il n'est pas dans la vue (qui arrive apres), on le montre tout de suite.
    this.changer({
      annonces: this.garderAnnonce({ n, nom: evenement.nom, trouve: evenement.trouve }),
      ...(message.seq > this.seqVue
        ? {
            tentativesEnAttente: [
              ...this.etatCourant.tentativesEnAttente,
              { texte: evenement.texte, trouve: evenement.trouve },
            ],
          }
        : {}),
    })
  }

  private garderAnnonce(annonce: AnnoncePartie): readonly AnnoncePartie[] {
    return [...this.etatCourant.annonces, annonce].slice(-ANNONCES_GARDEES)
  }

  private surAck(id: string): boolean {
    if (id === this.idJoin) {
      this.idJoin = null
      this.changer({ statut: 'suivie' })
      this.rattraperLeDessin()
      // Snapshot et dessin sont arrives avant l'ack : si les nombres different encore, on repart une fois de plus.
      this.verifierLeNombreDActions()
      return true
    }
    return this.enVol.delete(id)
  }

  private surErreur(id: string, code: CodeErreurTempsReel): boolean {
    if (id === this.idJoin) {
      this.idJoin = null
      if (code === 'ERREUR_INTERNE' || code === 'TROP_DE_REQUETES') {
        clearTimeout(this.minuteurRelance)
        this.minuteurRelance = setTimeout(() => this.joindre(), RELANCE_PARTIE_MS)
      } else if (code !== 'REQUETE_INVALIDE' && code !== 'VERSION_NON_SUPPORTEE') {
        // PARTIE_INTROUVABLE, PARTIE_TERMINEE, PAS_DANS_LA_SALLE… : la salle dira ce qu'il en est.
        this.changer({ statut: 'perdue' })
      }
      return true
    }
    const action = this.enVol.get(id)
    if (action === undefined) return false
    this.enVol.delete(id)
    this.compteurRefus += 1
    this.changer({ refus: { n: this.compteurRefus, code } })
    // Un dessin refuse (ou une partie qui n'existe plus pour le serveur) : notre feuille n'est plus la sienne.
    if (action === 'dessiner') this.repartirDuServeur = true
    if (action === 'dessiner' || code === 'PARTIE_INTROUVABLE') this.resynchroniser()
    return true
  }

  // --------------------------------------------------------------------------------------------------------- actions

  choisirMot(mot: string): boolean {
    return this.envoyerAction({ type: 'choisir_mot', donnees: { mot } })
  }

  deviner(texte: string): boolean {
    return this.envoyerAction({ type: 'deviner', donnees: { texte } })
  }

  /**
   * Un morceau de dessin du dessinateur : ajoute TOUT DE SUITE a sa feuille (le trait suit le doigt sans attendre le reseau),
   * envoye au plus 10 fois par seconde. Le serveur le renverra en direct avec son `index` : deja recu, il est ignore.
   */
  dessiner(action: Action): void {
    const { actions } = this.etatCourant
    this.changer({ actions: [...actions, action] })
    this.file.push(action)
    this.viderLaFile()
  }

  private viderLaFile(): void {
    clearTimeout(this.minuteurFile)
    this.minuteurFile = undefined
    const prochaine = this.file[0]
    if (prochaine === undefined) return
    const attente = this.dernierEnvoiDessin + PAS_DESSIN_MS - this.maintenant()
    if (attente > 0) {
      this.minuteurFile = setTimeout(() => this.viderLaFile(), attente)
      return
    }
    this.file.shift()
    this.dernierEnvoiDessin = this.maintenant()
    this.envoyerAction({ type: 'dessiner', donnees: prochaine })
    if (this.file.length > 0)
      this.minuteurFile = setTimeout(() => this.viderLaFile(), PAS_DESSIN_MS)
  }

  private envoyerAction(action: ActionDeJeu): boolean {
    if (this.termine || !this.connecte) return false
    const id = this.lien.nouvelId()
    if (!this.lien.envoyer(messageActionDePartie(id, this.partieId, action))) return false
    this.enVol.set(id, action.type)
    return true
  }

  // -------------------------------------------------------------------------------------------------------------- etat

  private changer(partiel: Partial<EtatPartie>): void {
    this.etatCourant = { ...this.etatCourant, ...partiel }
    this.surChangement(this.etatCourant)
  }
}

/** Deux actions de dessin sont la meme quand elles ont les memes champs (le serveur et l'echo local en ont les memes). */
function memeAction(a: Action, b: Action | undefined): boolean {
  return b !== undefined && JSON.stringify(a) === JSON.stringify(b)
}
