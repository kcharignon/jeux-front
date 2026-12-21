// Des vues et des etats de partie pour les tests : la partie a trois joueurs (Lea, Tom, Eva), Tom dessine, Lea est « moi ».
import type { JoueurDansSalle } from '../src/api/types'
import type { VueJeu } from '../src/fonctionnalites/temps-reel/protocolePartie'
import type { EtatPartie } from '../src/fonctionnalites/temps-reel/suiviPartie'

export const PARTIE_ID = '018f0000-0000-7000-8000-000000000009'
export const LEA = 'MEMBREAC'
export const TOM = 'MEMBREAB'
export const EVA = 'MEMBREAD'

export function vueDePartie(partiel: Partial<VueJeu> = {}): VueJeu {
  return {
    role: 'devineur',
    phase: 'dessin',
    manche: 1,
    manches: 3,
    dessinateur: TOM,
    echeanceMs: 1_000_030_000,
    joueurs: [
      { id: TOM, points: 0, aTrouve: false },
      { id: LEA, points: 0, aTrouve: false },
      { id: EVA, points: 0, aTrouve: false },
    ],
    propositions: null,
    mot: null,
    indice: '___-___',
    dessinCompte: 0,
    mesTentatives: [],
    points: null,
    classement: null,
    ...partiel,
  }
}

export function etatDePartie(partiel: Partial<EtatPartie> = {}): EtatPartie {
  return {
    partieId: PARTIE_ID,
    statut: 'suivie',
    vue: vueDePartie(),
    finLocaleMs: null,
    actions: [],
    feuille: 0,
    tentativesEnAttente: [],
    annonces: [],
    refus: null,
    ...partiel,
  }
}

/** Les joueurs de la salle de la partie : Lea (moi, hote), Tom, Eva. */
export const JOUEURS_DE_SALLE: readonly JoueurDansSalle[] = [
  { id: LEA, pseudo: 'Léa', estHote: true, estMoi: true },
  { id: TOM, pseudo: 'Tom', estHote: false, estMoi: false },
  { id: EVA, pseudo: 'Eva', estHote: false, estMoi: false },
]
