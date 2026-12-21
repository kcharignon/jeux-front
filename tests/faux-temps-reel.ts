// Faux serveur temps reel, fidele au protocole v1 (api/realtime/protocole.md) : assez pour suivre une salle, la voir bouger,
// couper la ligne et reprendre. Il s'appuie sur le faux back REST (tests/faux-back.ts : memes salles, memes evenements) et ne
// sait RIEN de la forme de la connexion : on lui donne des `ConnexionServeur` (un tuyau ou ecrire, un moyen de fermer).
// Les tests unitaires le branchent a un faux WebSocket (tests/faux-websocket.ts), les tests de bout en bout a
// `page.routeWebSocket` (e2e/faux-temps-reel.ts). Il ne parle jamais a un vrai serveur. Uuid et tickets factices seulement.
import type { Action } from '../src/fonctionnalites/dessin'
import type { EvenementJournal, FauxBack } from './faux-back'
import { PartieFausse, type Sortie } from './faux-jeu'

/** Le tuyau d'une connexion, vu du serveur. */
export interface ConnexionServeur {
  envoyer(trame: string): void
  fermer(code: number): void
  /** L'adresse que le client a ouverte, quand on la connait (pour verifier qu'aucun secret n'y passe). */
  readonly adresse?: string
}

interface Suivi {
  readonly code: string
  /** L'identifiant PUBLIC du membre (jamais l'uuid du joueur). */
  readonly membreId: string
}

interface EtatConnexion {
  /** L'uuid du joueur (secret : il ne sort jamais d'ici). `null` avant `hello`. */
  joueurId: string | null
  suivi: Suivi | null
  /** La partie suivie par `game.join`, avec l'identifiant PUBLIC du membre qui la joue. */
  partie: { readonly partieId: string; readonly membreId: string } | null
}

interface Enveloppe {
  v: 1
  type: string
  id?: string
  seq?: number
  payload: Record<string, unknown>
}

const CODE = /^[A-HJKMNP-Z2-9]{6}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class FauxTempsReel {
  private readonly connexions = new Map<ConnexionServeur, EtatConnexion>()
  /** Tous les messages que les clients ont envoyes, dans l'ordre (diagnostic des tests). */
  readonly recus: { type: string; message: Enveloppe }[] = []
  /** Tous les messages que le serveur a envoyes (pour les rejouer contre les schemas). */
  readonly envoyes: Enveloppe[] = []
  /** Ce que chaque joueur a recu (cle = uuid du joueur factice) : sert a verifier ce qu'un devineur n'a JAMAIS recu. */
  readonly recuPar = new Map<string, Enveloppe[]>()
  /** Les parties en cours, par identifiant. */
  readonly parties = new Map<string, PartieFausse>()
  /** Ecart de l'horloge du serveur avec celle de l'appareil (ms) : les comptes a rebours ne doivent pas s'en soucier. */
  decalageHorlogeMs = 0
  /** Les adresses ouvertes par les clients, dans l'ordre. */
  readonly adresses: string[] = []
  /** Evenements gardes dans le journal d'une salle : au dela, une reprise recoit un instantane. */
  journalMax = 500
  /** Si faux, le serveur ne repond plus aux `ping` (ligne morte). */
  repondreAuxPings = true
  /** Si vrai, le serveur est injoignable : toute connexion qui s'ouvre est coupee aussitot (la ligne ne tient pas). */
  injoignable = false
  /** Si vrai, le prochain `hello` refuse son ticket (fermeture 4001), puis tout redevient normal. */
  refuserProchainTicket = false
  /** Fermeture imposee a la prochaine connexion qui dit `hello`, apres quoi tout redevient normal (ex. 4003). */
  fermerProchainHelloAvec: number | null = null
  private readonly arreterEcoute: () => void

  constructor(private readonly back: FauxBack) {
    this.arreterEcoute = back.surEvenement((code, evenement) => this.diffuser(code, evenement))
  }

  /** Detache le serveur du faux back (fin d'un test). */
  arreter(): void {
    this.arreterEcoute()
  }

  /** Nombre de connexions ouvertes (qui ont dit `hello` ou non). */
  get nombreDeConnexions(): number {
    return this.connexions.size
  }

  /** Les identifiants publics des membres qui suivent la salle en ce moment. */
  presents(code: string): string[] {
    const ids = new Set<string>()
    for (const etat of this.connexions.values())
      if (etat.suivi?.code === code) ids.add(etat.suivi.membreId)
    return [...ids]
  }

  // ------------------------------------------------------------------------------------------------ vie des connexions

  ouvrir(connexion: ConnexionServeur): void {
    if (connexion.adresse !== undefined) this.adresses.push(connexion.adresse)
    if (this.injoignable) {
      connexion.fermer(1006)
      return
    }
    this.connexions.set(connexion, { joueurId: null, suivi: null, partie: null })
  }

  fermee(connexion: ConnexionServeur): void {
    const etat = this.connexions.get(connexion)
    this.connexions.delete(connexion)
    if (etat?.suivi) this.diffuserPresence(etat.suivi.code)
  }

  /** La ligne est coupee par le serveur (ou le reseau) : tout le monde est ferme, tout le monde se reconnectera. */
  couperToutes(code = 1006): void {
    for (const connexion of this.connexions.keys()) {
      connexion.fermer(code)
      this.fermee(connexion)
    }
  }

  /** Arret annonce : `server.shutdown`, puis fermeture 1001. */
  arretAnnonce(reconnexionDans = 2): void {
    for (const connexion of this.connexions.keys()) {
      this.envoyer(connexion, 'server.shutdown', { reconnexionDans })
      connexion.fermer(1001)
      this.fermee(connexion)
    }
  }

  /** Ferme les connexions d'UN joueur (son telephone se met en veille). */
  couperJoueur(joueurId: string, code = 1006): void {
    for (const [connexion, etat] of this.connexions)
      if (etat.joueurId === joueurId) {
        connexion.fermer(code)
        this.fermee(connexion)
      }
  }

  // ---------------------------------------------------------------------------------------------------- messages recus

  recevoir(connexion: ConnexionServeur, trame: string): void {
    const etat = this.connexions.get(connexion)
    if (!etat) return
    let message: Enveloppe
    try {
      message = JSON.parse(trame) as Enveloppe
    } catch {
      if (etat.joueurId === null) this.rejeter(connexion, 4005)
      else this.erreur(connexion, undefined, 'REQUETE_INVALIDE')
      return
    }
    this.recus.push({ type: message.type, message })
    if (etat.joueurId === null) {
      if (message.type !== 'hello') return this.rejeter(connexion, 4004)
      return this.hello(connexion, etat, message)
    }
    switch (message.type) {
      case 'ping':
        if (this.repondreAuxPings) this.envoyer(connexion, 'pong', {}, { id: message.id })
        return
      case 'room.join':
        return this.rejoindre(connexion, etat, message)
      case 'game.join':
        return this.suivrePartie(connexion, etat, message)
      case 'game.leave':
        etat.partie = null
        return this.envoyer(connexion, 'ack', {}, { id: message.id })
      case 'game.action':
        return this.agir(connexion, etat, message)
      case 'room.leave':
        if (etat.suivi) {
          const { code } = etat.suivi
          etat.suivi = null
          this.diffuserPresence(code)
        }
        return this.envoyer(connexion, 'ack', {}, { id: message.id })
      default:
        return this.erreur(connexion, message.id, 'REQUETE_INVALIDE')
    }
  }

  private hello(connexion: ConnexionServeur, etat: EtatConnexion, message: Enveloppe): void {
    const ticket = message.payload.ticket
    const joueurId = typeof ticket === 'string' ? this.back.consommerTicket(ticket) : null
    if (this.refuserProchainTicket || joueurId === null) {
      this.refuserProchainTicket = false
      return this.rejeter(connexion, 4001)
    }
    if (this.fermerProchainHelloAvec !== null) {
      const code = this.fermerProchainHelloAvec
      this.fermerProchainHelloAvec = null
      return this.rejeter(connexion, code)
    }
    const deJoueur = [...this.connexions.values()].filter((e) => e.joueurId === joueurId).length
    if (deJoueur >= 8) return this.rejeter(connexion, 4003)
    etat.joueurId = joueurId
    this.envoyer(connexion, 'welcome', {
      version: 1,
      heureServeur: new Date().toISOString(),
      pingSecondes: 25,
      silenceMaxSecondes: 60,
    })
  }

  private rejoindre(connexion: ConnexionServeur, etat: EtatConnexion, message: Enveloppe): void {
    const { code, seq } = message.payload
    const id = message.id
    if (
      typeof code !== 'string' ||
      !CODE.test(code) ||
      (seq !== undefined && typeof seq !== 'number')
    )
      return this.erreur(connexion, id, 'REQUETE_INVALIDE')
    const salle = this.back.salles.get(code)
    if (!salle) return this.erreur(connexion, id, 'SALLE_INTROUVABLE')
    const membre = salle.membres.find((m) => m.id === etat.joueurId)
    if (!membre) return this.erreur(connexion, id, 'PAS_DANS_LA_SALLE')

    etat.suivi = { code, membreId: membre.publicId }
    const gardes = salle.journal.slice(-this.journalMax)
    const premierGarde = gardes[0]?.seq ?? salle.seq + 1
    // Rejouable : le client est au bon endroit du journal (ni en avance, ni trop en retard).
    const rejouable = seq !== undefined && seq <= salle.seq && seq + 1 >= premierGarde
    if (rejouable) {
      for (const entree of gardes.filter((e) => e.seq > seq))
        this.envoyerEvenement(connexion, code, entree)
    } else {
      this.envoyer(connexion, 'room.snapshot', {
        salle: this.back.vuePour(salle, etat.joueurId as string),
        presents: this.presents(code),
      })
    }
    this.envoyer(connexion, 'ack', { seq: salle.seq }, { id })
    this.diffuserPresence(code)
  }

  // ------------------------------------------------------------------------------------------------------------ parties

  /** L'heure du serveur, en ms depuis 1970 (decalee de `decalageHorlogeMs` : jamais celle de l'appareil). */
  readonly horloge = (): number => Date.now() + this.decalageHorlogeMs

  /** La partie `partieId`, creee a la premiere demande avec les membres de la salle qui la joue (identifiants publics). */
  private partie(partieId: string): { partie: PartieFausse; code: string } | null {
    for (const salle of this.back.salles.values()) {
      if (salle.partie?.id !== partieId) continue
      let partie = this.parties.get(partieId)
      if (!partie) {
        partie = new PartieFausse(
          partieId,
          salle.membres.map((m) => m.publicId),
          this.horloge,
        )
        this.parties.set(partieId, partie)
      }
      return { partie, code: salle.code }
    }
    return null
  }

  /** L'identifiant public du joueur dans la salle de cette partie, ou `null` s'il n'y est pas. */
  private membreDePartie(code: string, joueurId: string | null): string | null {
    return this.back.salles.get(code)?.membres.find((m) => m.id === joueurId)?.publicId ?? null
  }

  private suivrePartie(connexion: ConnexionServeur, etat: EtatConnexion, message: Enveloppe): void {
    const { partieId } = message.payload
    if (typeof partieId !== 'string' || !UUID.test(partieId))
      return this.erreur(connexion, message.id, 'REQUETE_INVALIDE')
    const trouvee = this.partie(partieId)
    const membreId = trouvee ? this.membreDePartie(trouvee.code, etat.joueurId) : null
    if (!trouvee || membreId === null)
      return this.erreur(connexion, message.id, 'PARTIE_INTROUVABLE')
    etat.partie = { partieId, membreId }
    this.envoyerInstantane(connexion, trouvee.partie, membreId)
    if (trouvee.partie.actions.length > 0)
      this.envoyer(connexion, 'game.dessin', {
        partieId,
        depuis: 0,
        actions: trouvee.partie.actions.slice(0, 400),
      })
    this.envoyer(connexion, 'ack', { seq: trouvee.partie.seq }, { id: message.id })
  }

  private agir(connexion: ConnexionServeur, etat: EtatConnexion, message: Enveloppe): void {
    const { partieId, type, donnees } = message.payload
    const refus = this.executer(etat.joueurId, partieId, type, donnees)
    if (refus !== null) return this.erreur(connexion, message.id, refus)
    const seq = typeof partieId === 'string' ? (this.parties.get(partieId)?.seq ?? 0) : 0
    this.envoyer(connexion, 'ack', { seq }, { id: message.id })
  }

  /**
   * Une action de partie, comme si ce joueur l'envoyait sur sa connexion. Rend le code d'erreur du protocole si elle est refusee, ou
   * `null` quand elle est prise (les evenements et instantanes sont alors partis chez tous ceux qui suivent la partie).
   */
  private executer(
    joueurId: string | null,
    partieId: unknown,
    type: unknown,
    donnees: unknown,
  ): string | null {
    if (typeof partieId !== 'string' || !UUID.test(partieId) || typeof type !== 'string')
      return 'REQUETE_INVALIDE'
    const trouvee = this.partie(partieId)
    const membreId = trouvee ? this.membreDePartie(trouvee.code, joueurId) : null
    if (!trouvee || membreId === null) return 'PARTIE_INTROUVABLE'
    const { partie } = trouvee
    const corps = (typeof donnees === 'object' && donnees !== null ? donnees : {}) as Record<
      string,
      unknown
    >
    let sortie: Sortie | string
    switch (type) {
      case 'choisir_mot':
        if (typeof corps.mot !== 'string' || corps.mot.length > 80) return 'REQUETE_INVALIDE'
        sortie = partie.choisirMot(membreId, corps.mot)
        break
      case 'deviner':
        if (typeof corps.texte !== 'string' || corps.texte === '' || corps.texte.length > 60)
          return 'REQUETE_INVALIDE'
        sortie = partie.deviner(membreId, corps.texte)
        break
      case 'dessiner':
        sortie = partie.dessiner(membreId, corps as unknown as Action)
        break
      default:
        return 'REQUETE_INVALIDE'
    }
    if (typeof sortie === 'string') return sortie
    this.diffuserPartie(partie, sortie)
    return null
  }

  /** Un AUTRE joueur (un autre telephone, qu'on ne montre pas) agit dans la partie : il choisit, dessine ou devine. `null` : pris. */
  jouer(joueurId: string, partieId: string, type: string, donnees: object): string | null {
    return this.executer(joueurId, partieId, type, donnees)
  }

  /** Dit a tous ceux qui suivent la partie ce que `sortie` demande : les evenements, puis chacun son instantane. */
  private diffuserPartie(partie: PartieFausse, sortie: Sortie): void {
    for (const evenement of sortie.evenements)
      for (const [connexion, etat] of this.connexions) {
        if (etat.partie?.partieId !== partie.partieId) continue
        if (evenement.pour !== 'tous' && evenement.pour !== etat.partie.membreId) continue
        this.envoyer(
          connexion,
          'game.event',
          { partieId: partie.partieId, nom: evenement.nom, donnees: evenement.donnees },
          { seq: partie.seq },
        )
      }
    if (sortie.instantane) this.diffuserInstantanes(partie)
  }

  private diffuserInstantanes(partie: PartieFausse): void {
    for (const [connexion, etat] of this.connexions)
      if (etat.partie?.partieId === partie.partieId)
        this.envoyerInstantane(connexion, partie, etat.partie.membreId)
  }

  private envoyerInstantane(
    connexion: ConnexionServeur,
    partie: PartieFausse,
    membreId: string,
  ): void {
    this.envoyer(connexion, 'game.snapshot', {
      partieId: partie.partieId,
      jeu: 'dessine-des-mots',
      seq: partie.seq,
      heureServeurMs: this.horloge(),
      vue: partie.vuePour(membreId),
    })
  }

  /** Le temps est ecoule (ou tous ont trouve) : le serveur passe a la phase suivante et le dit a tous. */
  avancerPartie(partieId: string): void {
    const partie = this.parties.get(partieId) ?? this.partie(partieId)?.partie
    if (!partie) throw new Error(`partie inconnue : ${partieId}`)
    partie.avancer()
    this.diffuserInstantanes(partie)
  }

  /** La partie finit (derniere manche, ou moins de deux joueurs) : l'instantane `fin`, PUIS `partie.terminee` (la salle est libre). */
  terminerPartie(partieId: string): void {
    const trouvee = this.partie(partieId)
    if (!trouvee) throw new Error(`partie inconnue : ${partieId}`)
    trouvee.partie.seq += 1
    trouvee.partie.terminer()
    this.diffuserInstantanes(trouvee.partie)
    this.back.terminerPartie(trouvee.code)
  }

  // ------------------------------------------------------------------------------------------------- messages envoyes

  private diffuser(code: string, entree: EvenementJournal): void {
    // La partie nait au lancement, avec les membres de CE moment ; un membre parti ne devine plus.
    if (entree.evenement.nom === 'partie.lancee') this.partie(entree.evenement.donnees.partieId)
    if (entree.evenement.nom === 'membre.parti') {
      const { membreId } = entree.evenement.donnees
      for (const partie of this.parties.values()) partie.partir(membreId)
    }
    for (const [connexion, etat] of this.connexions) {
      if (etat.suivi?.code !== code) continue
      this.envoyerEvenement(connexion, code, entree)
      // Le partant recoit son propre depart, puis plus rien de cette salle.
      const { evenement } = entree
      if (evenement.nom === 'membre.parti' && evenement.donnees.membreId === etat.suivi.membreId) {
        etat.suivi = null
      }
    }
    if (entree.evenement.nom === 'membre.parti') this.diffuserPresence(code)
  }

  private envoyerEvenement(
    connexion: ConnexionServeur,
    code: string,
    entree: EvenementJournal,
  ): void {
    this.envoyer(
      connexion,
      'room.event',
      { code, nom: entree.evenement.nom, donnees: entree.evenement.donnees },
      { seq: entree.seq },
    )
  }

  private diffuserPresence(code: string): void {
    const presents = this.presents(code)
    for (const [connexion, etat] of this.connexions)
      if (etat.suivi?.code === code) this.envoyer(connexion, 'room.presence', { code, presents })
  }

  private erreur(connexion: ConnexionServeur, id: string | undefined, code: string): void {
    this.envoyer(connexion, 'error', { code }, id === undefined ? {} : { id })
  }

  private rejeter(connexion: ConnexionServeur, code: number): void {
    connexion.fermer(code)
    this.fermee(connexion)
  }

  private envoyer(
    connexion: ConnexionServeur,
    type: string,
    payload: Record<string, unknown>,
    entete: { id?: string | undefined; seq?: number } = {},
  ): void {
    const trame = JSON.stringify({ v: 1, type, ...entete, payload })
    const enveloppe = JSON.parse(trame) as Enveloppe
    this.envoyes.push(enveloppe)
    const joueurId = this.connexions.get(connexion)?.joueurId
    if (joueurId) this.recuPar.set(joueurId, [...(this.recuPar.get(joueurId) ?? []), enveloppe])
    connexion.envoyer(trame)
  }
}
