import type { Salle } from '../../api/types'
import type { Action } from '../dessin'
import { ClientTempsReel, type EtatClient, type RaisonAbandon } from './client'
import type { FabriqueTempsReel } from './instance'
import { messageRejoindre, type CodeErreurTempsReel, type MessageServeur } from './protocole'
import { appliquerEvenement } from './salleEnDirect'
import { SuiviPartie, type EtatPartie } from './suiviPartie'

// Suivre UNE salle en direct : ouvrir la connexion, `room.join` avec le dernier `seq` connu, rejouer les evenements dans
// l'ordre, remplacer tout par un instantane quand il en vient un ou quand un `seq` saute, garder les presents.
// Logique pure (aucun Vue, aucun Pinia) : le store de la salle la regarde et la montre.

export type ConnexionSalle =
  /** Premiere connexion en cours : pas encore de quoi s'inquieter. */
  | 'connexion'
  /** La salle est suivie en direct, a jour. */
  | 'direct'
  /** La ligne est coupee (ou ne s'ouvre pas) : on revient toute seule ; l'etat montre le dernier connu. */
  | 'reconnexion'
  /** On n'essaie plus (voir `raisonAbandon`). */
  | 'abandon'

export interface EtatSuivi {
  /** La salle telle que le temps reel la connait (`null` tant qu'aucun etat n'est arrive). */
  readonly salle: Salle | null
  /** Identifiants publics des membres connectes en ce moment, `null` quand on ne sait pas (pas en direct). */
  readonly presents: readonly string[] | null
  readonly connexion: ConnexionSalle
  readonly raisonAbandon: RaisonAbandon | null
  /** Le serveur dit que cette salle n'est plus la (`SALLE_INTROUVABLE`) ou que ce joueur n'en est plus membre. */
  readonly perte: 'SALLE_INTROUVABLE' | 'PAS_DANS_LA_SALLE' | null
  /** Ce joueur a quitte la salle (depuis un autre onglet) : il ne recevra plus rien. */
  readonly parti: boolean
  /** La partie suivie (sur l'ecran de jeu), `null` sinon. Elle voyage sur la connexion de la salle. */
  readonly partie: EtatPartie | null
}

/** Un refus passager du serveur (`ERREUR_INTERNE`, debit) : on redemande la salle apres ce delai. */
export const RELANCE_JOIN_MS = 3000

export class SuiviSalle {
  private etatCourant: EtatSuivi
  private readonly client: ClientTempsReel
  private idJoin: string | null = null
  private synchronise = false
  private dejaSynchronise = false
  private resyncEnCours = false
  /** Les presents tels que le serveur les a donnes ; montres seulement quand on est en direct. */
  private presentsRecus: readonly string[] | null = null
  private etatClient: EtatClient = 'inactif'
  private minuteurRelance: ReturnType<typeof setTimeout> | undefined
  private partie: SuiviPartie | null = null

  constructor(
    private readonly code: string,
    salleInitiale: Salle | null,
    fabrique: FabriqueTempsReel,
    private readonly surChangement: (etat: EtatSuivi) => void,
  ) {
    this.etatCourant = {
      salle: salleInitiale,
      presents: null,
      connexion: 'connexion',
      raisonAbandon: null,
      perte: null,
      parti: false,
      partie: null,
    }
    this.client = new ClientTempsReel({
      url: fabrique.url,
      creerSocket: fabrique.creerSocket,
      demanderTicket: fabrique.demanderTicket,
      ...(fabrique.hasard === undefined ? {} : { hasard: fabrique.hasard }),
      ecouteur: {
        surEtat: (etat, raison) => this.surEtatClient(etat, raison),
        surConnecte: () => {
          this.joindre(true)
          // La reprise vaut aussi pour la partie : `game.join` apres chaque (re)connexion
          this.partie?.surConnecte()
        },
        surMessage: (message) => this.surMessage(message),
      },
    })
  }

  get etat(): EtatSuivi {
    return this.etatCourant
  }

  get decalageHorlogeMs(): number {
    return this.client.ecartHorlogeMs
  }

  demarrer(): void {
    this.client.demarrer()
  }

  arreter(): void {
    clearTimeout(this.minuteurRelance)
    // La connexion se ferme : la partie n'a plus a dire quoi que ce soit (aucun `game.leave`, la salle part avec).
    const partie = this.partie
    this.partie = null
    partie?.figer()
    this.client.arreter()
  }

  /** Repart apres un abandon (« Reessayer »). */
  relancer(): void {
    this.client.relancer()
  }

  /** L'appareil se rallume ou le reseau revient. */
  reveiller(): void {
    this.client.reveiller()
  }

  /**
   * Une lecture REST de la salle (quand le direct ne marche pas, on lit toujours) : elle remplace l'etat si elle est plus
   * recente (son `seq` est plus grand) ; les evenements deja vus sont ensuite ignores, comme toujours.
   */
  integrerLecture(salle: Salle): void {
    if (salle.code !== this.code) return
    const actuelle = this.etatCourant.salle
    if (actuelle === null || salle.seq > actuelle.seq) this.changer({ salle })
  }

  // ---------------------------------------------------------------------------------------------------------- partie

  /** Suit la partie `partieId` (sur l'ecran de jeu). Deja suivie : ne fait rien ; une autre partie remplace la precedente. */
  suivrePartie(partieId: string): void {
    if (this.partie?.partieId === partieId) return
    this.partie?.quitter()
    const courante = new SuiviPartie(
      partieId,
      {
        envoyer: (message) => this.client.envoyer(message),
        nouvelId: () => this.client.nouvelId(),
      },
      (etat) => {
        if (this.partie === courante) this.changer({ partie: etat })
      },
    )
    this.partie = courante
    this.changer({ partie: courante.etat })
    // La connexion est deja ouverte : le `surConnecte` de l'ecouteur est passe, on joint tout de suite.
    if (this.etatClient === 'connecte') courante.surConnecte()
  }

  /** On quitte l'ecran de jeu : `game.leave`, et plus rien de la partie n'est gardee. */
  quitterPartie(): void {
    if (this.partie === null) return
    this.partie.quitter()
    this.partie = null
    this.changer({ partie: null })
  }

  /** La partie est finie et la salle est libre : on ne la suit plus mais sa derniere vue (le classement) reste montree. */
  figerPartie(): void {
    this.partie?.figer()
  }

  choisirMot(mot: string): boolean {
    return this.partie?.choisirMot(mot) ?? false
  }

  deviner(texte: string): boolean {
    return this.partie?.deviner(texte) ?? false
  }

  dessiner(action: Action): void {
    this.partie?.dessiner(action)
  }

  // ------------------------------------------------------------------------------------------------------- connexion

  private surEtatClient(etat: EtatClient, raison: RaisonAbandon | null): void {
    this.etatClient = etat
    if (etat !== 'connecte') {
      this.synchronise = false
      this.idJoin = null
      this.resyncEnCours = false
      this.presentsRecus = null
      clearTimeout(this.minuteurRelance)
      this.partie?.surDeconnecte()
    }
    this.changer({ raisonAbandon: etat === 'abandonne' ? raison : null })
  }

  /** `room.join` : avec le dernier `seq` connu (reprise), ou sans (instantane assure). */
  private joindre(avecSeq: boolean): void {
    const salle = this.etatCourant.salle
    const id = this.client.nouvelId()
    this.idJoin = id
    this.synchronise = false
    this.client.envoyer(
      messageRejoindre(id, this.code, avecSeq && salle !== null ? salle.seq : undefined),
    )
    this.changer({})
  }

  /** Un trou, ou un etat incoherent : on redemande l'instantane (une seule fois a la fois). */
  private resynchroniser(): void {
    if (this.resyncEnCours) return
    this.resyncEnCours = true
    this.joindre(false)
  }

  private surMessage(message: MessageServeur): void {
    switch (message.type) {
      case 'room.snapshot':
        if (message.salle.code !== this.code) return
        this.resyncEnCours = false
        this.presentsRecus = message.presents
        this.changer({ salle: message.salle })
        return
      case 'room.event':
        this.surEvenement(message)
        return
      case 'room.presence':
        if (message.code !== this.code) return
        this.presentsRecus = message.presents
        this.changer({})
        return
      case 'ack':
        this.surAck(message)
        return
      case 'error':
        this.surErreur(message)
        return
      case 'game.snapshot':
      case 'game.dessin':
      case 'game.event':
        this.partie?.surMessage(message)
        return
      default:
        // `server.shutdown` : la fermeture 1001 qui suit lance la reconnexion (le client s'en charge).
        return
    }
  }

  private surEvenement(message: Extract<MessageServeur, { type: 'room.event' }>): void {
    if (message.code !== this.code) return
    const salle = this.etatCourant.salle
    // Pas d'etat a faire evoluer : l'instantane demande va tout apporter.
    if (salle === null) return
    // Deja vu (rejeu apres une reprise, doublon) : ignore.
    if (message.seq <= salle.seq) return
    if (message.seq !== salle.seq + 1) return this.resynchroniser()
    const { salle: apres, moiParti } = appliquerEvenement(salle, message.seq, message.evenement)
    this.changer(moiParti ? { salle: apres, parti: true } : { salle: apres })
    // Plus rien ne viendra de cette salle pour ce joueur : on rend la connexion.
    if (moiParti) this.client.arreter()
  }

  private surAck(message: Extract<MessageServeur, { type: 'ack' }>): void {
    if (message.id !== this.idJoin) {
      this.partie?.surMessage(message)
      return
    }
    const salle = this.etatCourant.salle
    // Le serveur a rejoue ce qui manquait AVANT l'ack : si nos numeros different encore, mieux vaut tout redemander.
    if (
      message.seq !== null &&
      salle !== null &&
      message.seq !== salle.seq &&
      !this.resyncEnCours
    ) {
      this.resynchroniser()
      return
    }
    this.resyncEnCours = false
    this.synchronise = true
    this.dejaSynchronise = true
    this.changer({})
  }

  private surErreur(message: Extract<MessageServeur, { type: 'error' }>): void {
    if (message.id === null) return
    if (message.id !== this.idJoin) {
      this.partie?.surMessage(message)
      return
    }
    const code: CodeErreurTempsReel = message.code
    if (code === 'SALLE_INTROUVABLE' || code === 'PAS_DANS_LA_SALLE') {
      this.client.arreter()
      this.changer({ perte: code })
    } else if (code === 'ERREUR_INTERNE' || code === 'TROP_DE_REQUETES') {
      // Refus passager : on redemande dans un instant (la connexion, elle, reste ouverte).
      clearTimeout(this.minuteurRelance)
      this.minuteurRelance = setTimeout(() => this.joindre(true), RELANCE_JOIN_MS)
    }
    // REQUETE_INVALIDE et VERSION_NON_SUPPORTEE : defaut de ce client ; le serveur ferme alors la ligne (4002, 4005).
  }

  // ----------------------------------------------------------------------------------------------------------- etat

  /** Met a jour l'etat visible : la connexion et les presents se deduisent de ce que l'on sait. */
  private changer(partiel: Partial<EtatSuivi>): void {
    const suivant = { ...this.etatCourant, ...partiel }
    const connexion = this.connexionVisible(suivant)
    this.etatCourant = {
      ...suivant,
      connexion,
      // On ne montre des presents que si on est en direct : sinon on ne sait pas.
      presents: connexion === 'direct' ? this.presentsRecus : null,
    }
    this.surChangement(this.etatCourant)
  }

  private connexionVisible(etat: EtatSuivi): ConnexionSalle {
    if (this.etatClient === 'abandonne' || etat.perte !== null || etat.parti) return 'abandon'
    if (this.synchronise && this.etatClient === 'connecte') return 'direct'
    if (this.dejaSynchronise || this.etatClient === 'attente') return 'reconnexion'
    return 'connexion'
  }
}
