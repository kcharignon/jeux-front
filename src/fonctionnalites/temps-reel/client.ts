import { ErreurApi } from '../../api/erreurs'
import {
  FERMETURE,
  lireMessageServeur,
  messageHello,
  messagePing,
  type Accueil,
  type MessageClient,
  type MessageServeur,
} from './protocole'

// Le client temps reel : une connexion WebSocket qui se (re)ouvre toute seule, avec un ticket neuf a chaque fois, qui dit
// `hello`, attend `welcome`, bat le coeur (`ping` / `pong`) et rend les messages du serveur a son ecouteur. Il ne sait RIEN
// des salles : suivre une salle (`room.join`, reprise sans trou) est le travail de `SuiviSalle`.
//
// Aucun acces direct au navigateur : le WebSocket, le ticket (REST), l'aleatoire sont injectes ; les delais sont ceux de
// `setTimeout` (les tests les avancent a la main). Un ticket est un secret : il n'est ni garde ni journalise.

/** Ce que le client attend d'une connexion : le `WebSocket` du navigateur y convient tel quel. */
export interface SocketLike {
  onopen: ((evenement: Event) => unknown) | null
  onmessage: ((evenement: MessageEvent) => unknown) | null
  onclose: ((evenement: CloseEvent) => unknown) | null
  onerror: ((evenement: Event) => unknown) | null
  send(donnees: string): void
  close(code?: number, raison?: string): void
}

export type EtatClient =
  /** Rien ne tourne (pas demarre, ou arrete). */
  | 'inactif'
  /** Un ticket est demande, la connexion s'ouvre, `welcome` n'est pas encore la. */
  | 'connexion'
  /** `welcome` recu : on peut parler. */
  | 'connecte'
  /** La connexion est perdue : une nouvelle tentative est programmee. */
  | 'attente'
  /** On n'essaie plus (voir `RaisonAbandon`) : seul `relancer()` repart. */
  | 'abandonne'

export type RaisonAbandon =
  /** Le back ne reconnait plus ce joueur : retour a l'accueil (le reste de l'application le gere). */
  | 'joueur-inconnu'
  /** Front trop ancien pour ce protocole : recharger la page. */
  | 'version'
  /** Huit connexions deja ouvertes pour ce joueur : fermer les autres onglets. */
  | 'trop-de-connexions'
  /** Message refuse par le serveur (trame trop grosse, premier message illisible) : defaut du client, pas de boucle. */
  | 'client-invalide'

export interface EcouteurClient {
  /** L'etat change (jamais deux fois de suite le meme). `raison` n'est donnee que pour `abandonne`. */
  surEtat(etat: EtatClient, raison: RaisonAbandon | null): void
  /** `welcome` recu, apres chaque (re)connexion : le moment de parler (ex. `room.join`). */
  surConnecte(accueil: Accueil): void
  /** Un message du serveur, apres `welcome` (jamais `pong`, ni un type inconnu). */
  surMessage(message: MessageServeur): void
}

export interface ParametresClient {
  /** Adresse du WebSocket (`wss://…/ws`). */
  url: string
  creerSocket: (url: string) => SocketLike
  /** `POST /api/v1/realtime/tickets` : un ticket NEUF. Lance une `ErreurApi` si le back refuse. */
  demanderTicket: () => Promise<string>
  ecouteur: EcouteurClient
  /** Un nombre entre 0 et 1 (par defaut `Math.random`). */
  hasard?: () => number
}

/** Attente avant la premiere nouvelle tentative, doublee a chaque echec jusqu'au plafond. */
export const ATTENTE_MIN_MS = 1000
export const ATTENTE_MAX_MS = 30_000
/** Part d'aleatoire de chaque attente : plus ou moins 20 %. */
export const ALEA_ATTENTE = 0.2
/** `welcome` doit arriver dans ce delai apres l'ouverture de la connexion (le serveur coupe a 5 s : 4004). */
export const DELAI_ACCUEIL_MS = 10_000
/** Un `ping` sans `pong` dans ce delai : la ligne est morte. */
export const DELAI_PONG_MS = 10_000
/** Debit depasse de facon repetee (4006) : on laisse retomber la charge avant de revenir. */
export const ATTENTE_TROP_DE_REQUETES_MS = 10_000

export class ClientTempsReel {
  private etatCourant: EtatClient = 'inactif'
  private raison: RaisonAbandon | null = null
  private socket: SocketLike | null = null
  /** Change a chaque (re)connexion ou arret : un resultat asynchrone d'une generation passee est ignore. */
  private generation = 0
  private echecs = 0
  private delaiImpose: number | null = null
  private delaiProgramme: number | null = null
  private minuteurReconnexion: ReturnType<typeof setTimeout> | undefined
  private minuteurAccueil: ReturnType<typeof setTimeout> | undefined
  private minuteurPing: ReturnType<typeof setInterval> | undefined
  private minuteurPong: ReturnType<typeof setTimeout> | undefined
  private pingEnAttente: string | null = null
  private compteurId = 0
  private ecartHorloge = 0
  private rejetes = 0

  constructor(private readonly parametres: ParametresClient) {}

  get etat(): EtatClient {
    return this.etatCourant
  }

  get raisonAbandon(): RaisonAbandon | null {
    return this.raison
  }

  /** Attente (ms) avant la prochaine tentative, quand une est programmee (sinon `null`). */
  get attenteProgrammee(): number | null {
    return this.etatCourant === 'attente' ? this.delaiProgramme : null
  }

  /** Echecs de connexion depuis la derniere reussite. */
  get nombreEchecs(): number {
    return this.echecs
  }

  /** Messages du serveur illisibles ou invalides, jetes (diagnostic des tests). */
  get messagesRejetes(): number {
    return this.rejetes
  }

  /** Heure du serveur moins celle de l'appareil, en ms (`welcome.heureServeur`) : pour regler un compte a rebours. */
  get ecartHorlogeMs(): number {
    return this.ecartHorloge
  }

  /** Un identifiant d'intention neuf (`A-Za-z0-9_-`, 64 au plus) : le serveur le repete dans `ack` ou `error`. */
  nouvelId(): string {
    this.compteurId += 1
    return `c${this.compteurId}`
  }

  demarrer(): void {
    if (this.etatCourant !== 'inactif') return
    void this.connecter()
  }

  /** Repart apres un abandon (bouton « Reessayer ») : l'attente repart de zero. */
  relancer(): void {
    if (this.etatCourant !== 'abandonne') return
    this.echecs = 0
    void this.connecter()
  }

  arreter(): void {
    this.generation += 1
    this.nettoyer()
    if (this.socket !== null) this.fermerSocket(this.socket, 1000)
    this.socket = null
    this.raison = null
    this.changer('inactif')
  }

  /**
   * L'appareil se rallume ou le reseau revient : pas la peine d'attendre la fin de l'attente. Perdue, la connexion repart tout
   * de suite ; ouverte, on verifie qu'elle vit (un `ping` : sans `pong` dans 10 s, elle est coupee).
   */
  reveiller(): void {
    if (this.etatCourant === 'attente') {
      clearTimeout(this.minuteurReconnexion)
      void this.connecter()
    } else if (this.etatCourant === 'connecte') {
      this.ping()
    }
  }

  /** Envoie un message ; `false` si la connexion n'est pas ouverte (rien n'est mis en file : l'intention sera refaite). */
  envoyer(message: MessageClient): boolean {
    if (this.etatCourant !== 'connecte' || this.socket === null) return false
    this.socket.send(JSON.stringify(message))
    return true
  }

  // -------------------------------------------------------------------------------------------------------- connexion

  private async connecter(): Promise<void> {
    this.generation += 1
    const generation = this.generation
    this.nettoyer()
    this.raison = null
    this.changer('connexion')

    let ticket: string
    try {
      ticket = await this.parametres.demanderTicket()
    } catch (erreur) {
      if (generation !== this.generation) return
      if (erreur instanceof ErreurApi && erreur.code === 'NON_AUTHENTIFIE') {
        this.abandonner('joueur-inconnu')
      } else {
        const attenteDemandee = erreur instanceof ErreurApi ? erreur.reessayerDans : null
        this.programmerReconnexion(attenteDemandee === null ? 0 : attenteDemandee * 1000)
      }
      return
    }
    if (generation !== this.generation) return

    let socket: SocketLike
    try {
      socket = this.parametres.creerSocket(this.parametres.url)
    } catch {
      this.programmerReconnexion(0)
      return
    }
    this.socket = socket
    socket.onopen = () => {
      if (this.socket === socket) socket.send(JSON.stringify(messageHello(ticket)))
    }
    socket.onmessage = (evenement) => {
      if (this.socket === socket) this.recevoir(evenement.data)
    }
    socket.onclose = (evenement) => {
      if (this.socket === socket) this.surFermeture(evenement.code)
    }
    // Une erreur de connexion est toujours suivie de `close` : c'est la que l'on reagit.
    socket.onerror = () => undefined
    this.minuteurAccueil = setTimeout(() => this.perdre(), DELAI_ACCUEIL_MS)
  }

  private recevoir(trame: unknown): void {
    const message = lireMessageServeur(trame)
    if (message === null) {
      this.rejetes += 1
      return
    }
    if (this.etatCourant === 'connexion') {
      if (message.type === 'welcome') this.accueilRecu(message.accueil)
      return
    }
    if (this.etatCourant !== 'connecte') return
    if (message.type === 'pong') {
      if (message.id === this.pingEnAttente) {
        clearTimeout(this.minuteurPong)
        this.pingEnAttente = null
      }
    } else if (message.type === 'server.shutdown') {
      // La fermeture 1001 suit : on s'y reconnectera apres ce delai, plus un peu d'aleatoire.
      this.delaiImpose = message.reconnexionDans * 1000 * (1 + this.hasard() * ALEA_ATTENTE)
      this.parametres.ecouteur.surMessage(message)
    } else if (message.type !== 'welcome' && message.type !== 'inconnu') {
      this.parametres.ecouteur.surMessage(message)
    }
  }

  private accueilRecu(accueil: Accueil): void {
    clearTimeout(this.minuteurAccueil)
    this.echecs = 0
    this.delaiImpose = null
    const heureServeur = Date.parse(accueil.heureServeur)
    this.ecartHorloge = Number.isNaN(heureServeur) ? 0 : heureServeur - Date.now()
    this.changer('connecte')
    this.minuteurPing = setInterval(() => this.ping(), accueil.pingSecondes * 1000)
    this.parametres.ecouteur.surConnecte(accueil)
  }

  private ping(): void {
    if (this.socket === null || this.pingEnAttente !== null) return
    const id = this.nouvelId()
    this.pingEnAttente = id
    this.socket.send(JSON.stringify(messagePing(id)))
    this.minuteurPong = setTimeout(() => this.perdre(), DELAI_PONG_MS)
  }

  /** La ligne ne repond plus (pas de `welcome`, pas de `pong`) : on la coupe sans attendre sa fermeture et on revient. */
  private perdre(): void {
    this.nettoyer()
    if (this.socket !== null) this.fermerSocket(this.socket, 1000)
    this.socket = null
    this.programmerReconnexion(0)
  }

  private surFermeture(code: number): void {
    this.nettoyer()
    this.socket = null
    switch (code) {
      case FERMETURE.tropGros:
      case FERMETURE.messageInvalide:
        this.abandonner('client-invalide')
        break
      case FERMETURE.versionNonSupportee:
        this.abandonner('version')
        break
      case FERMETURE.tropDeConnexions:
        this.abandonner('trop-de-connexions')
        break
      case FERMETURE.tropDeRequetes:
        this.programmerReconnexion(ATTENTE_TROP_DE_REQUETES_MS)
        break
      // 1001 (arret annonce), 4001 (ticket refuse : un neuf sera demande), 4004, 4008, 1006 (coupure) et tout le reste.
      default:
        this.programmerReconnexion(0)
    }
  }

  private abandonner(raison: RaisonAbandon): void {
    this.raison = raison
    this.changer('abandonne')
  }

  /** Attente 1 s, puis 2, 4, 8… jusqu'a 30 s, plus ou moins 20 % ; au moins `auMoins` ms ; `server.shutdown` impose la sienne. */
  private programmerReconnexion(auMoins: number): void {
    let delai: number
    if (this.delaiImpose !== null) {
      delai = this.delaiImpose
      this.delaiImpose = null
    } else {
      const base = Math.min(ATTENTE_MAX_MS, ATTENTE_MIN_MS * 2 ** this.echecs)
      delai = base * (1 + (this.hasard() * 2 - 1) * ALEA_ATTENTE)
    }
    delai = Math.max(delai, auMoins)
    this.echecs += 1
    this.delaiProgramme = delai
    this.changer('attente')
    this.minuteurReconnexion = setTimeout(() => void this.connecter(), delai)
  }

  // ------------------------------------------------------------------------------------------------------------ outils

  private hasard(): number {
    return (this.parametres.hasard ?? Math.random)()
  }

  private changer(etat: EtatClient): void {
    if (etat === this.etatCourant) return
    this.etatCourant = etat
    this.parametres.ecouteur.surEtat(etat, this.raison)
  }

  /** Arrete tous les minuteurs de la connexion en cours (jamais l'etat). */
  private nettoyer(): void {
    clearTimeout(this.minuteurReconnexion)
    clearTimeout(this.minuteurAccueil)
    clearInterval(this.minuteurPing)
    clearTimeout(this.minuteurPong)
    this.pingEnAttente = null
  }

  /** On n'ecoute plus cette connexion (ses evenements tardifs ne comptent pas) puis on la ferme. */
  private fermerSocket(socket: SocketLike, code: number): void {
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null
    try {
      socket.close(code)
    } catch {
      // Deja fermee : rien a faire.
    }
  }
}
