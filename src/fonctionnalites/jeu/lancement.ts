import type { Jeu, Salle } from '../../api/types'

/**
 * Peut-on lancer ce jeu avec autant de joueurs ? Un CONSEIL pour l'ecran (griser le bouton et dire pourquoi), jamais une
 * decision : c'est le back qui refuse (`NOMBRE_DE_JOUEURS_INVALIDE`, 422) et son refus reste affiche si l'ecran etait en retard.
 * Les bornes viennent du catalogue (`GET /api/v1/jeux`), jamais d'un nombre ecrit ici.
 */
export type RegleDeLancement = 'ok' | 'trop-peu' | 'trop'

export function regleDeLancement(
  jeu: Pick<Jeu, 'joueursMin' | 'joueursMax'>,
  nombreDeJoueurs: number,
): RegleDeLancement {
  if (nombreDeJoueurs < jeu.joueursMin) return 'trop-peu'
  if (nombreDeJoueurs > jeu.joueursMax) return 'trop'
  return 'ok'
}

/** Le joueur qui regarde est l'hote de la salle (il lance les parties). Le back reste juge : `PAS_HOTE` (403). */
export function suisHote(salle: Pick<Salle, 'joueurs'>): boolean {
  return salle.joueurs.some((joueur) => joueur.estMoi && joueur.estHote)
}

/** Nom a montrer pour un jeu ; l'identifiant lui-meme si le catalogue n'est pas la (ou ne le connait plus). */
export function nomDuJeu(jeux: readonly Jeu[] | undefined, id: string): string {
  return jeux?.find((jeu) => jeu.id === id)?.nom ?? id
}

/** Le premier jeu lancable tout de suite avec les joueurs presents, ou `null`. */
export function jeuLancable(jeux: readonly Jeu[] | undefined, nombreDeJoueurs: number): Jeu | null {
  return jeux?.find((jeu) => regleDeLancement(jeu, nombreDeJoueurs) === 'ok') ?? null
}

/**
 * L'action principale de la salle (un seul bouton principal par ecran) : retourner dans la partie quand il y en a une, lancer
 * un jeu quand on est l'hote et qu'on peut, sinon inviter.
 */
export function actionPrincipale(
  salle: Salle,
  jeux: readonly Jeu[] | undefined,
): 'entrer' | 'lancer' | 'inviter' {
  if (salle.partie) return 'entrer'
  if (suisHote(salle) && jeuLancable(jeux, salle.joueurs.length) !== null) return 'lancer'
  return 'inviter'
}
