// Faux back en memoire, fidele au contrat (docs/api, api/contract.json) : assez pour jouer tout le parcours sans serveur.
// Sert aux tests de composant ET aux tests de bout en bout (jamais un vrai back, ADR 0007). Uuid factices seulement.
import type { CodeErreur, Salle } from '../src/api/types'

export interface RequeteFausse {
  methode: string
  chemin: string
  authorization: string | null
  corps: unknown
}

export interface ReponseFausse {
  statut: number
  corps?: unknown
  entetes?: Record<string, string>
}

interface MembreFaux {
  /** L'uuid du joueur (secret : jamais dans une reponse destinee a un autre joueur). */
  id: string
  /** L'identifiant PUBLIC du membre dans la salle (8 caracteres de l'alphabet des codes). */
  publicId: string
  pseudo: string
}

/** Un evenement du journal de la salle, tel que le temps reel le rejoue (protocole, `room.event`). */
export type EvenementFaux =
  | { nom: 'membre.arrive'; donnees: { membre: { id: string; pseudo: string; estHote: boolean } } }
  | { nom: 'membre.parti'; donnees: { membreId: string; nouvelHoteId: string | null } }
  | { nom: 'membre.renomme'; donnees: { membreId: string; pseudo: string } }
  | { nom: 'partie.lancee'; donnees: { jeu: string; partieId: string } }
  | { nom: 'partie.terminee'; donnees: { partieId: string } }

export interface EvenementJournal {
  readonly seq: number
  readonly evenement: EvenementFaux
}

export interface SalleFausse {
  code: string
  expireLe: string
  membres: MembreFaux[]
  /** Numero du dernier evenement du journal. */
  seq: number
  journal: EvenementJournal[]
  partie: { jeu: string; id: string } | null
}

const CAPACITE = 8
const ALPHABET_CODES = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
/** Le catalogue du faux back : un seul jeu, comme le vrai au depart. */
const JEUX = [{ id: 'dessine-des-mots', nom: 'Dessine des mots', joueursMin: 2, joueursMax: 8 }]

function sansAccentsNiCasse(texte: string): string {
  return texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function erreur(statut: number, code: CodeErreur, entetes?: Record<string, string>): ReponseFausse {
  return { statut, corps: { error: { message: code } }, ...(entetes ? { entetes } : {}) }
}

export class FauxBack {
  /** Joueurs connus du back : uuid -> pseudo d'origine. */
  readonly joueurs = new Map<string, string>()
  readonly salles = new Map<string, SalleFausse>()
  /** Toutes les requetes recues, « METHODE /chemin », dans l'ordre. */
  readonly journal: string[] = []
  /** Codes que `POST /salles` rendra, dans l'ordre (puis `ZZZ` + compteur). */
  codesAVenir: string[] = ['K7M2QX', 'P4R8TN', 'H3W9YC']
  /** Si defini, TOUTE requete recoit cette erreur (coupure de service simulee). */
  forcerErreur: ReponseFausse | null = null
  /** Si vrai, plus aucune reponse n'arrive : coupure du reseau (le client voit un echec de `fetch`). */
  coupureReseau = false
  /** Reponses imposees UNE SEULE FOIS a la prochaine requete « METHODE /chemin » correspondante, puis oubliees. */
  readonly reponsesUneFois: { cle: string; reponse: ReponseFausse }[] = []
  /** Tickets de connexion temps reel emis et pas encore utilises : ticket -> uuid du joueur. */
  readonly tickets = new Map<string, string>()
  private readonly ecouteurs = new Set<(code: string, evenement: EvenementJournal) => void>()
  private compteur = 0
  private compteurSalles = 0
  private compteurMembres = 0
  private compteurTickets = 0

  /** Ecoute les evenements de salle (le faux serveur temps reel s'y branche). Rend la fonction qui arrete d'ecouter. */
  surEvenement(ecouteur: (code: string, evenement: EvenementJournal) => void): () => void {
    this.ecouteurs.add(ecouteur)
    return () => this.ecouteurs.delete(ecouteur)
  }

  /** Un ticket n'est valable qu'une fois : rend le joueur auquel il appartient, ou `null` (inconnu, deja utilise). */
  consommerTicket(ticket: string): string | null {
    const id = this.tickets.get(ticket) ?? null
    this.tickets.delete(ticket)
    return id !== null && this.joueurs.has(id) ? id : null
  }

  /** L'identifiant public d'un membre d'une salle (deterministe : « MEMB » + 4 caracteres tires du compteur). */
  private creerIdPublic(): string {
    this.compteurMembres += 1
    let n = this.compteurMembres
    let fin = ''
    for (let k = 0; k < 4; k++) {
      fin = ALPHABET_CODES.charAt(n % ALPHABET_CODES.length) + fin
      n = Math.floor(n / ALPHABET_CODES.length)
    }
    return `MEMB${fin}`
  }

  private membre(id: string, pseudo: string): MembreFaux {
    return { id, publicId: this.creerIdPublic(), pseudo }
  }

  /** Ajoute un evenement au journal de la salle (seq + 1) et le diffuse a ceux qui ecoutent. */
  private journaliser(salle: SalleFausse, evenement: EvenementFaux): void {
    salle.seq += 1
    const entree: EvenementJournal = { seq: salle.seq, evenement }
    salle.journal.push(entree)
    for (const ecouteur of this.ecouteurs) ecouteur(salle.code, entree)
  }

  /** Uuid factice (jamais un vrai identifiant de joueur). */
  creerUuidFactice(): string {
    this.compteur += 1
    return `0193f8a0-0000-7000-8000-${String(this.compteur).padStart(12, '0')}`
  }

  /** Cree directement un joueur connu (comme si l'uuid avait ete rendu plus tot). */
  ajouterJoueur(pseudo: string): string {
    const id = this.creerUuidFactice()
    this.joueurs.set(id, pseudo)
    return id
  }

  /** Le back ne reconnait plus ce joueur (expire). */
  oublier(id: string): void {
    this.retirer(id)
    this.joueurs.delete(id)
  }

  /** Remplit une salle d'amis factices (pour tester « pleine » ou « pseudo pris »). */
  ajouterSalle(code: string, pseudos: string[]): void {
    const salle: SalleFausse = {
      code,
      expireLe: this.expiration(),
      membres: [],
      seq: 0,
      journal: [],
      partie: null,
    }
    this.salles.set(code, salle)
    for (const pseudo of pseudos) this.faireArriver(salle, this.ajouterJoueur(pseudo), pseudo)
  }

  /** La partie de la salle finit (le moteur de jeu du vrai back en decide) : la salle est libre, le journal le dit. */
  terminerPartie(code: string): void {
    const salle = this.salles.get(code)
    if (!salle?.partie) return
    const { id } = salle.partie
    salle.partie = null
    this.journaliser(salle, { nom: 'partie.terminee', donnees: { partieId: id } })
  }

  /** Un membre entre dans la salle : il prend sa place a la fin, et le journal le dit. */
  private faireArriver(salle: SalleFausse, id: string, pseudo: string): void {
    const membre = this.membre(id, pseudo)
    salle.membres.push(membre)
    this.journaliser(salle, {
      nom: 'membre.arrive',
      donnees: { membre: { id: membre.publicId, pseudo, estHote: salle.membres.length === 1 } },
    })
  }

  /** Un nouveau joueur entre dans cette salle, par la porte de derriere (comme un autre navigateur qui aurait rejoint). Rend son uuid. */
  ajouterMembre(code: string, pseudo: string): string {
    const salle = this.salles.get(code)
    if (!salle) throw new Error(`salle inconnue : ${code}`)
    const id = this.ajouterJoueur(pseudo)
    this.faireArriver(salle, id, pseudo)
    return id
  }

  /** Le membre de ce joueur dans sa salle (identifiant public compris), s'il est dans une salle. */
  membreDe(id: string): { salle: SalleFausse; membre: MembreFaux } | null {
    const salle = this.salleDe(id)
    const membre = salle?.membres.find((m) => m.id === id)
    return salle && membre ? { salle, membre } : null
  }

  salleDe(id: string): SalleFausse | null {
    for (const salle of this.salles.values())
      if (salle.membres.some((m) => m.id === id)) return salle
    return null
  }

  private expiration(): string {
    return '2026-12-20T21:30:00+00:00'
  }

  /** La salle telle que ce joueur la lit (REST et instantane du temps reel : meme forme). */
  vuePour(salle: SalleFausse, pourId: string): Salle {
    return this.vue(salle, pourId)
  }

  private vue(salle: SalleFausse, pourId: string): Salle {
    return {
      code: salle.code,
      capacite: CAPACITE,
      expireLe: salle.expireLe,
      seq: salle.seq,
      joueurs: salle.membres.map((membre, index) => ({
        id: membre.publicId,
        pseudo: membre.pseudo,
        estHote: index === 0,
        estMoi: membre.id === pourId,
      })),
      partie: salle.partie,
    }
  }

  /** Le membre quitte sa salle. Le journal dit qui est le nouvel hote (le premier arrive), sauf si la salle se vide. */
  private retirer(id: string): void {
    const salle = this.salleDe(id)
    const partant = salle?.membres.find((m) => m.id === id)
    if (!salle || !partant) return
    const etaitHote = salle.membres[0] === partant
    salle.membres = salle.membres.filter((m) => m.id !== id)
    if (salle.membres.length === 0) {
      this.salles.delete(salle.code)
      return
    }
    this.journaliser(salle, {
      nom: 'membre.parti',
      donnees: {
        membreId: partant.publicId,
        nouvelHoteId: etaitHote ? (salle.membres[0] as MembreFaux).publicId : null,
      },
    })
  }

  traiter(requete: RequeteFausse): ReponseFausse {
    this.journal.push(`${requete.methode} ${requete.chemin}`)
    if (this.forcerErreur) return this.forcerErreur
    const index = this.reponsesUneFois.findIndex(
      (imposee) => imposee.cle === `${requete.methode} ${requete.chemin}`,
    )
    if (index >= 0) return this.reponsesUneFois.splice(index, 1)[0]!.reponse

    if (requete.methode === 'GET' && requete.chemin === '/api/v1/health') return { statut: 204 }

    if (requete.methode === 'POST' && requete.chemin === '/api/v1/joueurs') {
      const corps = requete.corps as { pseudo?: unknown } | null
      if (typeof corps?.pseudo !== 'string') return erreur(400, 'REQUETE_INVALIDE')
      const longueur = [...corps.pseudo.normalize('NFC').trim()].length
      if (longueur < 2 || longueur > 20) return erreur(422, 'PSEUDO_INVALIDE')
      const id = this.creerUuidFactice()
      const pseudo = corps.pseudo.normalize('NFC').trim().replace(/\s+/g, ' ')
      this.joueurs.set(id, pseudo)
      return { statut: 201, corps: { id, pseudo, expireLe: this.expiration() } }
    }

    // Toutes les autres routes demandent un uuid connu.
    const id = requete.authorization?.startsWith('Bearer ') ? requete.authorization.slice(7) : null
    const pseudoDuJoueur = id === null ? undefined : this.joueurs.get(id)
    if (id === null || pseudoDuJoueur === undefined) return erreur(401, 'NON_AUTHENTIFIE')

    if (requete.methode === 'GET' && requete.chemin === '/api/v1/moi') {
      const salle = this.salleDe(id)
      return {
        statut: 200,
        corps: { pseudo: pseudoDuJoueur, salleCourante: salle ? this.vue(salle, id) : null },
      }
    }

    // Changer son pseudo, meme dans une salle : tout ou rien. Un autre membre qui porte deja ce pseudo (casse et accents
    // ignores) : 409, rien ne change. Sa propre casse peut changer. L'ordre d'arrivee et l'hote ne bougent pas.
    if (requete.methode === 'PUT' && requete.chemin === '/api/v1/moi/pseudo') {
      const corps = requete.corps as { pseudo?: unknown } | null
      if (typeof corps?.pseudo !== 'string') return erreur(400, 'REQUETE_INVALIDE')
      const pseudo = corps.pseudo.normalize('NFC').trim().replace(/\s+/g, ' ')
      const longueur = [...pseudo].length
      if (longueur < 2 || longueur > 20) return erreur(422, 'PSEUDO_INVALIDE')
      const salle = this.salleDe(id)
      if (
        salle?.membres.some(
          (m) => m.id !== id && sansAccentsNiCasse(m.pseudo) === sansAccentsNiCasse(pseudo),
        )
      ) {
        return erreur(409, 'PSEUDO_DEJA_PRIS')
      }
      this.joueurs.set(id, pseudo)
      const moi = salle?.membres.find((m) => m.id === id)
      if (salle && moi && moi.pseudo !== pseudo) {
        moi.pseudo = pseudo
        this.journaliser(salle, {
          nom: 'membre.renomme',
          donnees: { membreId: moi.publicId, pseudo },
        })
      }
      return { statut: 200, corps: { pseudo, salleCourante: salle ? this.vue(salle, id) : null } }
    }

    // Ticket de connexion temps reel : secret, a usage unique (consomme par le faux serveur temps reel).
    if (requete.methode === 'POST' && requete.chemin === '/api/v1/realtime/tickets') {
      this.compteurTickets += 1
      const ticket = `tk${String(this.compteurTickets).padStart(6, '0')}`.padEnd(43, 'A')
      this.tickets.set(ticket, id)
      return { statut: 201, corps: { ticket, expireDans: 30 } }
    }

    if (requete.methode === 'GET' && requete.chemin === '/api/v1/jeux') {
      return { statut: 200, corps: { member: JEUX, totalItems: JEUX.length } }
    }

    const lancement = /^\/api\/v1\/salles\/([^/]+)\/parties$/.exec(requete.chemin)
    if (requete.methode === 'POST' && lancement) {
      const code = (lancement[1] ?? '').toUpperCase()
      const salle = this.salles.get(code)
      if (!salle || !/^[A-HJKMNP-Z2-9]{6}$/.test(code)) return erreur(404, 'SALLE_INTROUVABLE')
      if (!salle.membres.some((m) => m.id === id)) return erreur(403, 'PAS_DANS_LA_SALLE')
      if (salle.membres[0]?.id !== id) return erreur(403, 'PAS_HOTE')
      const corps = requete.corps as { jeu?: unknown } | null
      if (typeof corps?.jeu !== 'string') return erreur(400, 'REQUETE_INVALIDE')
      const jeu = JEUX.find((j) => j.id === corps.jeu)
      if (!jeu) return erreur(404, 'JEU_INCONNU')
      if (salle.partie !== null) return erreur(409, 'PARTIE_EN_COURS')
      if (salle.membres.length < jeu.joueursMin || salle.membres.length > jeu.joueursMax)
        return erreur(422, 'NOMBRE_DE_JOUEURS_INVALIDE')
      salle.partie = { jeu: jeu.id, id: this.creerUuidFactice() }
      this.journaliser(salle, {
        nom: 'partie.lancee',
        donnees: { jeu: jeu.id, partieId: salle.partie.id },
      })
      return {
        statut: 201,
        corps: this.vue(salle, id),
        entetes: { Location: `/api/v1/salles/${code}` },
      }
    }

    if (requete.methode === 'POST' && requete.chemin === '/api/v1/salles') {
      this.retirer(id)
      this.compteurSalles += 1
      const code = this.codesAVenir.shift() ?? `ZZ${String(this.compteurSalles).padStart(4, '2')}`
      const corps = requete.corps as { pseudo?: unknown } | null
      const pseudo = typeof corps?.pseudo === 'string' ? corps.pseudo.trim() : pseudoDuJoueur
      const salle: SalleFausse = {
        code,
        expireLe: this.expiration(),
        membres: [],
        seq: 0,
        journal: [],
        partie: null,
      }
      this.salles.set(code, salle)
      this.faireArriver(salle, id, pseudo)
      return {
        statut: 201,
        corps: this.vue(salle, id),
        entetes: { Location: `/api/v1/salles/${code}` },
      }
    }

    const correspondance = /^\/api\/v1\/salles\/([^/]+)(\/rejoindre|\/quitter)?$/.exec(
      requete.chemin,
    )
    if (correspondance) {
      const code = (correspondance[1] ?? '').toUpperCase()
      const action = correspondance[2]
      const salle = this.salles.get(code)

      if (requete.methode === 'POST' && action === '/quitter') {
        this.retirer(id)
        return { statut: 204 }
      }
      if (!salle || !/^[A-HJKMNP-Z2-9]{6}$/.test(code)) return erreur(404, 'SALLE_INTROUVABLE')
      if (requete.methode === 'GET' && action === undefined) {
        if (!salle.membres.some((m) => m.id === id)) return erreur(403, 'PAS_DANS_LA_SALLE')
        return { statut: 200, corps: this.vue(salle, id) }
      }
      if (requete.methode === 'POST' && action === '/rejoindre') {
        if (salle.membres.some((m) => m.id === id))
          return { statut: 200, corps: this.vue(salle, id) }
        const corps = requete.corps as { pseudo?: unknown } | null
        const pseudo = typeof corps?.pseudo === 'string' ? corps.pseudo.trim() : pseudoDuJoueur
        if (salle.membres.length >= CAPACITE) return erreur(409, 'SALLE_PLEINE')
        if (
          salle.membres.some((m) => sansAccentsNiCasse(m.pseudo) === sansAccentsNiCasse(pseudo))
        ) {
          return erreur(409, 'PSEUDO_DEJA_PRIS')
        }
        this.retirer(id)
        this.faireArriver(salle, id, pseudo)
        return { statut: 200, corps: this.vue(salle, id) }
      }
    }

    return erreur(404, 'SALLE_INTROUVABLE')
  }
}
