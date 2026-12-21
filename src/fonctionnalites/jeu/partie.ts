import type { JoueurDansSalle } from '../../api/types'
import { t } from '../../i18n'
import type { Action } from '../dessin'
import type { AnnoncePartie } from '../temps-reel/suiviPartie'
import type { Tentative, VueJeu } from '../temps-reel/protocolePartie'

// Ce que l'ecran de « Dessine des mots » calcule a partir de la vue : des fonctions pures, sans Vue ni reseau.

/** Bornes du serveur pour le dessin d'une manche (api/realtime/protocole.md : 4 000 points et 400 actions). */
export const ACTIONS_MAX = 400
export const POINTS_MAX = 4000

/** Secondes restantes, arrondies au-dessus (« 1 s » jusqu'a la fin) ; `null` sans echeance. Jamais negatif. */
export function secondesRestantes(finLocaleMs: number | null, maintenantMs: number): number | null {
  if (finLocaleMs === null) return null
  return Math.max(0, Math.ceil((finLocaleMs - maintenantMs) / 1000))
}

/** Le nombre de lettres du mot, d'apres l'indice (un `_` par lettre, `-` tel quel). */
export function nombreDeLettres(indice: string): number {
  return [...indice].filter((signe) => signe === '_').length
}

/** L'indice a lire a l'oeil : un blanc entre chaque signe (`___-__` devient `_ _ _ - _ _`). */
export function indiceEspace(indice: string): string {
  return [...indice].join(' ')
}

/** La feuille du dessinateur est pleine : le serveur refuserait le morceau suivant (`ACTION_ILLEGALE`). */
export function feuillePleine(actions: readonly Action[]): boolean {
  if (actions.length >= ACTIONS_MAX) return true
  let points = 0
  for (const action of actions) if (action.op === 'trait') points += action.points.length
  return points >= POINTS_MAX
}

/** Mes propositions : celles de la vue, puis celles que le serveur vient de juger et que la vue ne porte pas encore. */
export function mesTentatives(vue: VueJeu, enAttente: readonly Tentative[]): readonly Tentative[] {
  return [...vue.mesTentatives, ...enAttente]
}

/** Les pseudos des membres de la partie : un joueur parti disparait de la salle, mais pas de l'ecran (classement, annonces). */
export function fusionnerPseudos(
  connus: ReadonlyMap<string, string>,
  joueurs: readonly JoueurDansSalle[],
): Map<string, string> {
  const fusion = new Map(connus)
  for (const joueur of joueurs) fusion.set(joueur.id, joueur.pseudo)
  return fusion
}

export function pseudoDe(pseudos: ReadonlyMap<string, string>, membre: string | null): string {
  return (membre === null ? undefined : pseudos.get(membre)) ?? t('partie.inconnu')
}

/** Les joueurs de la vue du plus de points au moins (egalite : l'ordre de la partie). */
export function classerParPoints(joueurs: VueJeu['joueurs']): VueJeu['joueurs'] {
  return [...joueurs].sort((a, b) => b.points - a.points)
}

/** La phrase que le lecteur d'ecran annonce ; jamais le mot. */
export function texteDAnnonce(
  annonce: AnnoncePartie,
  pseudos: ReadonlyMap<string, string>,
  moi: string | null,
): string {
  if (annonce.nom === 'tentative.resultat')
    return annonce.trouve ? t('partie.annonceTrouve') : t('partie.annoncePasCa')
  // Mon propre « a trouve » est deja annonce par mon resultat
  return annonce.joueur === moi
    ? ''
    : t('partie.annonceATrouve', { pseudo: pseudoDe(pseudos, annonce.joueur) })
}

export function libellePoints(n: number): string {
  return n === 1 ? t('partie.point', { n }) : t('partie.points', { n })
}
