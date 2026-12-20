// Code d'une salle : 6 caracteres de l'alphabet du contrat (sans 0, O, 1, I, L : on ne les confond pas a l'oral),
// insensible a la casse a la saisie, toujours rendu en majuscules (schema `CodeSalle` du contrat).
export const ALPHABET_CODE_SALLE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const LONGUEUR_CODE_SALLE = 6

const MOTIF = /^[A-HJKMNP-Z2-9]{6}$/

/** Vrai pour un code deja normalise (majuscules). */
export function estCodeSalleValide(code: string): boolean {
  return MOTIF.test(code)
}

/** Ce que le joueur a tape ou colle, ramene a un code : majuscules, sans espaces ni tirets, au plus 6 caracteres. */
export function normaliserCodeSalle(saisie: string): string {
  return saisie
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .slice(0, LONGUEUR_CODE_SALLE)
}
