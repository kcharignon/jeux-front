// Regles locales du pseudo (le back reste juge : le pseudo qui fait foi est celui qu'il rend).
// Il compte en POINTS DE CODE, pas en unites UTF-16 : un pseudo d'emojis de 20 signes est valide.
export const PSEUDO_MIN = 2
export const PSEUDO_MAX = 20

/** Pour valider et envoyer : forme normalisee (NFC), sans espaces au bord ni espaces repetes. */
export function normaliserPseudo(brut: string): string {
  return brut.normalize('NFC').trim().replace(/\s+/g, ' ')
}

export function longueurPseudo(pseudo: string): number {
  return [...pseudo].length
}

export function pseudoAcceptable(pseudo: string): boolean {
  const longueur = longueurPseudo(pseudo)
  return longueur >= PSEUDO_MIN && longueur <= PSEUDO_MAX
}
