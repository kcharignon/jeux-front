// Un faux WebSocket de navigateur (cote client) relie a un faux serveur temps reel EN MEMOIRE (tests/faux-temps-reel.ts) : les
// tests unitaires du client et du suivi de salle n'ouvrent jamais de vraie connexion. Les messages arrivent de facon asynchrone
// (un tour de microtache), comme sur un vrai reseau.
import type { SocketLike } from '../src/fonctionnalites/temps-reel/client'
import type { ConnexionServeur, FauxTempsReel } from './faux-temps-reel'

const apres = (action: () => void) => void Promise.resolve().then(action)

export class FauxWebSocket implements SocketLike {
  onopen: ((evenement: Event) => unknown) | null = null
  onmessage: ((evenement: MessageEvent) => unknown) | null = null
  onclose: ((evenement: CloseEvent) => unknown) | null = null
  onerror: ((evenement: Event) => unknown) | null = null
  /** Ce que le client a envoye, lu en JSON, dans l'ordre. */
  readonly envoyes: { type: string; id?: string; payload: Record<string, unknown> }[] = []
  /** Code avec lequel le client a ferme, s'il l'a fait. */
  fermeParLeClient: number | null = null
  /** La fermeture est decidee (le serveur n'envoie plus rien) ; ce qui etait deja en route arrive quand meme, avant `onclose`. */
  private fermant = false
  /** `onclose` est passe : plus rien n'arrive. */
  termine = false
  readonly connexion: ConnexionServeur

  constructor(
    readonly url: string,
    private readonly serveur: FauxTempsReel,
    /** Si vrai, la connexion n'aboutit pas (le serveur est injoignable) : `onerror` puis `onclose` 1006. */
    refusee: boolean,
  ) {
    this.connexion = {
      envoyer: (trame) => {
        if (this.fermant) return
        apres(() => {
          if (!this.termine) this.onmessage?.(new MessageEvent('message', { data: trame }))
        })
      },
      fermer: (code) => this.terminer(code),
    }
    apres(() => {
      if (this.fermant) return
      if (refusee) {
        this.onerror?.(new Event('error'))
        this.terminer(1006)
        return
      }
      this.serveur.ouvrir(this.connexion)
      this.onopen?.(new Event('open'))
    })
  }

  send(donnees: string): void {
    this.envoyes.push(JSON.parse(donnees) as FauxWebSocket['envoyes'][number])
    apres(() => {
      if (!this.fermant) this.serveur.recevoir(this.connexion, donnees)
    })
  }

  close(code = 1000): void {
    if (this.fermant) return
    this.fermeParLeClient = code
    this.serveur.fermee(this.connexion)
    this.fermant = true
    this.termine = true
  }

  /** Le serveur (ou le reseau) ferme : le client le sait par `onclose`, apres les messages deja en route. */
  private terminer(code: number): void {
    if (this.fermant) return
    this.fermant = true
    apres(() => {
      this.termine = true
      this.onclose?.(new CloseEvent('close', { code }))
    })
  }
}

/** La « fabrique » que le client appelle pour ouvrir une connexion : garde toutes celles qu'il a ouvertes. */
export class FauxReseau {
  readonly sockets: FauxWebSocket[] = []
  /** Tant que c'est vrai, aucune connexion n'aboutit. */
  injoignable = false

  constructor(readonly serveur: FauxTempsReel) {}

  readonly creerSocket = (url: string): FauxWebSocket => {
    const socket = new FauxWebSocket(url, this.serveur, this.injoignable)
    this.sockets.push(socket)
    return socket
  }

  get dernier(): FauxWebSocket {
    return this.sockets[this.sockets.length - 1] as FauxWebSocket
  }
}
