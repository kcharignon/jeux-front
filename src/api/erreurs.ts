import type { CodeErreur } from './types'

// Liste d'execution des codes du contrat. La verification ci-dessous fait echouer la compilation si le contrat
// ajoute ou retire un code : on ne peut pas oublier de traiter (et de traduire, src/i18n) un nouveau code.
export const CODES_ERREUR = [
  'REQUETE_INVALIDE',
  'PSEUDO_INVALIDE',
  'NON_AUTHENTIFIE',
  'PAS_DANS_LA_SALLE',
  'SALLE_INTROUVABLE',
  'SALLE_PLEINE',
  'PSEUDO_DEJA_PRIS',
  'PAS_HOTE',
  'PARTIE_EN_COURS',
  'PARTIE_INTROUVABLE',
  'JEU_INCONNU',
  'NOMBRE_DE_JOUEURS_INVALIDE',
  'ACTION_ILLEGALE',
  'PAS_DEVINEUR',
  'PARTIE_TERMINEE',
  'TROP_DE_REQUETES',
  'ERREUR_INTERNE',
] as const satisfies readonly CodeErreur[]

type CodeManquant = Exclude<CodeErreur, (typeof CODES_ERREUR)[number]>
const _aucunCodeOublie: [CodeManquant] extends [never] ? true : never = true
void _aucunCodeOublie

/** Un code du contrat, ou un des deux cas que le front distingue lui-meme. */
export type CodeAffiche = CodeErreur | 'RESEAU' | 'INCONNU'

export function estCodeErreur(valeur: unknown): valeur is CodeErreur {
  return typeof valeur === 'string' && (CODES_ERREUR as readonly string[]).includes(valeur)
}

/**
 * Une erreur de l'API, portee par son CODE (en majuscules, en francais) : le texte vient de src/i18n, jamais du serveur.
 * - `RESEAU` : le serveur n'a pas ete joint (coupure, Wi-Fi) ; rien n'a change.
 * - `INCONNU` : reponse d'erreur que le contrat ne decrit pas (page de proxy, corps illisible).
 */
export class ErreurApi extends Error {
  constructor(
    readonly code: CodeAffiche,
    /** Statut HTTP, ou `null` si le serveur n'a pas ete joint. */
    readonly statut: number | null,
    /** Secondes a attendre (`Retry-After`, sur un 429), sinon `null`. */
    readonly reessayerDans: number | null = null,
  ) {
    super(code)
    this.name = 'ErreurApi'
  }
}

function secondesAttendre(reponse: Response): number | null {
  const valeur = reponse.headers.get('Retry-After')
  const secondes = valeur === null ? Number.NaN : Number.parseInt(valeur, 10)
  return Number.isFinite(secondes) && secondes >= 0 ? secondes : null
}

/** Lit le corps d'erreur `{error: {message: CODE}}` du contrat ; tout autre contenu devient `INCONNU`. */
export function erreurDepuisReponse(corps: unknown, reponse: Response): ErreurApi {
  const message =
    typeof corps === 'object' && corps !== null && 'error' in corps
      ? (corps.error as { message?: unknown } | null)?.message
      : undefined
  const code = estCodeErreur(message) ? message : 'INCONNU'
  return new ErreurApi(code, reponse.status, secondesAttendre(reponse))
}
