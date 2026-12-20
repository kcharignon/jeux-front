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
  id: string
  pseudo: string
}

interface SalleFausse {
  code: string
  expireLe: string
  membres: MembreFaux[]
}

const CAPACITE = 8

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
  private compteur = 0
  private compteurSalles = 0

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
    this.joueurs.delete(id)
    for (const salle of this.salles.values())
      salle.membres = salle.membres.filter((m) => m.id !== id)
  }

  /** Remplit une salle d'amis factices (pour tester « pleine » ou « pseudo pris »). */
  ajouterSalle(code: string, pseudos: string[]): void {
    const membres = pseudos.map((pseudo) => ({ id: this.ajouterJoueur(pseudo), pseudo }))
    this.salles.set(code, { code, expireLe: this.expiration(), membres })
  }

  salleDe(id: string): SalleFausse | null {
    for (const salle of this.salles.values())
      if (salle.membres.some((m) => m.id === id)) return salle
    return null
  }

  private expiration(): string {
    return '2026-12-20T21:30:00+00:00'
  }

  private vue(salle: SalleFausse, pourId: string): Salle {
    return {
      code: salle.code,
      capacite: CAPACITE,
      expireLe: salle.expireLe,
      joueurs: salle.membres.map((membre, index) => ({
        pseudo: membre.pseudo,
        estHote: index === 0,
        estMoi: membre.id === pourId,
      })),
    }
  }

  private retirer(id: string): void {
    const salle = this.salleDe(id)
    if (!salle) return
    salle.membres = salle.membres.filter((m) => m.id !== id)
    if (salle.membres.length === 0) this.salles.delete(salle.code)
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
      if (moi) moi.pseudo = pseudo
      return { statut: 200, corps: { pseudo, salleCourante: salle ? this.vue(salle, id) : null } }
    }

    if (requete.methode === 'POST' && requete.chemin === '/api/v1/salles') {
      this.retirer(id)
      this.compteurSalles += 1
      const code = this.codesAVenir.shift() ?? `ZZ${String(this.compteurSalles).padStart(4, '2')}`
      const corps = requete.corps as { pseudo?: unknown } | null
      const pseudo = typeof corps?.pseudo === 'string' ? corps.pseudo.trim() : pseudoDuJoueur
      const salle: SalleFausse = { code, expireLe: this.expiration(), membres: [{ id, pseudo }] }
      this.salles.set(code, salle)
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
        salle.membres.push({ id, pseudo })
        return { statut: 200, corps: this.vue(salle, id) }
      }
    }

    return erreur(404, 'SALLE_INTROUVABLE')
  }
}
