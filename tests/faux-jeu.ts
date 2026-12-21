// Faux moteur de « Dessine des mots », fidele au PROTOCOLE (api/realtime/protocole.md, section « Parties » ; schemas `game.*`) et
// pas aux regles fines du vrai jeu : assez pour jouer tous les ecrans sans le vrai back. Deterministe : les mots proposes sont
// fixes et les phases n'avancent que quand le test le demande (`avancer`) ; l'heure vient d'une fonction qu'on lui prete.
// Il ne parle pas au reseau : il rend ce qui doit etre dit, et `FauxTempsReel` le distribue.
import type { Action } from '../src/fonctionnalites/dessin'

export type PhaseFausse = 'choix' | 'dessin' | 'revelation' | 'fin'

export const DUREE_CHOIX_MS = 15_000
export const DUREE_DESSIN_MS = 30_000
export const DUREE_REVELATION_MS = 6_000

/** Les trois mots proposes a chaque manche (le premier est pris d'office quand personne ne choisit). */
export const PROPOSITIONS: readonly (readonly [string, string, string])[] = [
  ['jet-ski', 'abricot', 'dauphin'],
  ['château', 'guitare', 'pirate'],
  ['girafe', 'volcan', 'parapluie'],
  ['pizza', 'robot', 'montgolfière'],
  ['crocodile', 'bonhomme de neige', 'fusée'],
  ['sirène', 'tracteur', 'igloo'],
  ['hérisson', 'moulin', 'cerf-volant'],
  ['dragon', 'bougie', 'toboggan'],
]

/** Ce que le serveur dit a la suite d'une action : des evenements (a tous ou a un membre) et, ou non, un nouvel instantane. */
export interface Sortie {
  readonly evenements: readonly {
    readonly pour: 'tous' | string
    readonly nom: 'dessin.action' | 'tentative.resultat' | 'joueur.a_trouve'
    readonly donnees: Record<string, unknown>
  }[]
  /** Vrai : un nouvel instantane part chez tous ceux qui suivent la partie. */
  readonly instantane: boolean
}

export type Refus = 'ACTION_ILLEGALE' | 'PAS_DEVINEUR' | 'PARTIE_TERMINEE'

function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[-\s]+/g, '')
}

export class PartieFausse {
  /** Les joueurs de la partie, dans l'ordre de dessin (identifiants publics). */
  readonly joueurs: readonly string[]
  manche = 1
  phase: PhaseFausse = 'choix'
  mot: string | null = null
  propositions: readonly string[]
  echeanceMs: number | null
  /** Numero de la derniere action qui a change l'etat (celui de l'instantane et des evenements qu'elle produit). */
  seq = 0
  readonly actions: Action[] = []
  readonly points = new Map<string, number>()
  /** Points de la manche qui vient de finir (a la revelation). */
  pointsManche = new Map<string, number>()
  readonly trouves: string[] = []
  readonly tentatives = new Map<string, { texte: string; trouve: boolean }[]>()
  /** Ceux qui sont partis : ils ne devinent plus, ne dessinent plus. */
  readonly partis = new Set<string>()
  private pointsDuDessin = 0

  constructor(
    readonly partieId: string,
    joueurs: readonly string[],
    private readonly maintenant: () => number,
  ) {
    this.joueurs = joueurs
    for (const joueur of joueurs) this.points.set(joueur, 0)
    this.propositions = PROPOSITIONS[0] ?? []
    this.echeanceMs = this.maintenant() + DUREE_CHOIX_MS
  }

  get manches(): number {
    return this.joueurs.length
  }

  get dessinateur(): string | null {
    return this.phase === 'fin' ? null : (this.joueurs[this.manche - 1] ?? null)
  }

  roleDe(membre: string): 'dessinateur' | 'devineur' | 'spectateur' {
    if (!this.joueurs.includes(membre) || this.partis.has(membre)) return 'spectateur'
    return membre === this.dessinateur ? 'dessinateur' : 'devineur'
  }

  // --------------------------------------------------------------------------------------------------------- la vue

  /** La vue de CE membre : tout ce qu'il a le droit de savoir, et rien de plus (schema `vue.json`, aucun champ en trop). */
  vuePour(membre: string): Record<string, unknown> {
    const role = this.roleDe(membre)
    const motVisible =
      this.mot !== null &&
      (this.phase === 'revelation' || (this.phase === 'dessin' && role === 'dessinateur'))
    return {
      role,
      phase: this.phase,
      manche: this.manche,
      manches: this.manches,
      dessinateur: this.dessinateur,
      echeanceMs: this.echeanceMs,
      joueurs: this.joueurs.map((id) => ({
        id,
        points: this.points.get(id) ?? 0,
        aTrouve: this.trouves.includes(id),
      })),
      propositions: this.phase === 'choix' && role === 'dessinateur' ? this.propositions : null,
      mot: motVisible ? this.mot : null,
      indice: this.phase === 'dessin' && this.mot !== null ? this.indice(this.mot) : null,
      dessinCompte: this.actions.length,
      mesTentatives: this.tentatives.get(membre) ?? [],
      points: this.phase === 'revelation' ? Object.fromEntries(this.pointsManche) : null,
      classement: this.phase === 'fin' ? this.classement() : null,
    }
  }

  private indice(mot: string): string {
    return [...mot].map((lettre) => (lettre === '-' || lettre === ' ' ? '-' : '_')).join('')
  }

  classement(): { joueur: string; points: number }[] {
    return [...this.points]
      .map(([joueur, points]) => ({ joueur, points }))
      .sort((a, b) => b.points - a.points)
  }

  // ------------------------------------------------------------------------------------------------------- actions

  choisirMot(membre: string, mot: string): Sortie | Refus {
    if (this.phase === 'fin') return 'PARTIE_TERMINEE'
    if (this.phase !== 'choix' || membre !== this.dessinateur || !this.propositions.includes(mot))
      return 'ACTION_ILLEGALE'
    this.seq += 1
    this.commencerLeDessin(mot)
    return { evenements: [], instantane: true }
  }

  deviner(membre: string, texte: string): Sortie | Refus {
    if (this.phase === 'fin') return 'PARTIE_TERMINEE'
    if (this.roleDe(membre) !== 'devineur') return 'PAS_DEVINEUR'
    if (this.phase !== 'dessin' || this.mot === null || this.trouves.includes(membre))
      return 'ACTION_ILLEGALE'
    const trouve = normaliser(texte) === normaliser(this.mot)
    this.seq += 1
    const liste = this.tentatives.get(membre) ?? []
    liste.push({ texte, trouve })
    this.tentatives.set(membre, liste)
    const evenements: Sortie['evenements'][number][] = [
      { pour: membre, nom: 'tentative.resultat', donnees: { texte, trouve } },
    ]
    if (trouve) {
      this.trouves.push(membre)
      // 20 a 100 points selon le temps restant (le vrai bareme, en plus simple).
      const restant = Math.max(0, (this.echeanceMs ?? 0) - this.maintenant())
      const gagnes = 20 + Math.floor((80 * restant) / DUREE_DESSIN_MS)
      this.pointsDuDessin += gagnes
      this.pointsManche.set(membre, gagnes)
      evenements.push({ pour: 'tous', nom: 'joueur.a_trouve', donnees: { joueur: membre } })
    }
    return { evenements, instantane: true }
  }

  dessiner(membre: string, action: Action): Sortie | Refus {
    if (this.phase === 'fin') return 'PARTIE_TERMINEE'
    if (this.phase !== 'dessin' || membre !== this.dessinateur || this.actions.length >= 400)
      return 'ACTION_ILLEGALE'
    this.seq += 1
    const index = this.actions.length
    this.actions.push(action)
    return {
      evenements: [{ pour: 'tous', nom: 'dessin.action', donnees: { index, action } }],
      // Jamais d'instantane pour un simple trace
      instantane: false,
    }
  }

  // --------------------------------------------------------------------------------- le temps (le test le fait passer)

  /** Le serveur passe a la phase suivante (le temps est ecoule, ou tous ont trouve) : choix, dessin, revelation, manche suivante, fin. */
  avancer(): void {
    this.seq += 1
    switch (this.phase) {
      case 'choix':
        this.commencerLeDessin(this.propositions[0] ?? 'chat')
        return
      case 'dessin': {
        const dessinateur = this.dessinateur
        if (dessinateur !== null) {
          const gagnes = Math.floor(this.pointsDuDessin / 2)
          this.pointsManche.set(dessinateur, gagnes)
          this.points.set(dessinateur, (this.points.get(dessinateur) ?? 0) + gagnes)
        }
        for (const [joueur, gagnes] of this.pointsManche)
          if (joueur !== dessinateur)
            this.points.set(joueur, (this.points.get(joueur) ?? 0) + gagnes)
        this.phase = 'revelation'
        this.echeanceMs = this.maintenant() + DUREE_REVELATION_MS
        return
      }
      case 'revelation':
        if (this.manche >= this.manches) return this.terminer()
        this.manche += 1
        this.phase = 'choix'
        this.mot = null
        this.propositions = PROPOSITIONS[(this.manche - 1) % PROPOSITIONS.length] ?? []
        this.actions.length = 0
        this.trouves.length = 0
        this.tentatives.clear()
        this.pointsManche = new Map()
        this.pointsDuDessin = 0
        this.echeanceMs = this.maintenant() + DUREE_CHOIX_MS
        return
      case 'fin':
        return
    }
  }

  /** La partie finit sur le classement du moment (a moins de deux joueurs, ou apres la derniere manche). */
  terminer(): void {
    this.phase = 'fin'
    this.mot = null
    this.echeanceMs = null
    this.actions.length = 0
    this.tentatives.clear()
  }

  /** Un joueur quitte la partie. */
  partir(membre: string): void {
    this.partis.add(membre)
  }

  private commencerLeDessin(mot: string): void {
    this.mot = mot
    this.phase = 'dessin'
    this.echeanceMs = this.maintenant() + DUREE_DESSIN_MS
  }
}
