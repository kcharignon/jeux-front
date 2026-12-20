// Sorties console enregistrees pendant un test. Le garde-fou de tests/setup.ts les refuse a la fin du test,
// sauf si le test les a explicitement reclamees avec `consommerSorties()` (cas d'un avertissement VOULU).
const sorties: string[] = []

export function enregistrerSortie(sortie: string): void {
  sorties.push(sortie)
}

/** Rend et efface les sorties console du test en cours : a appeler seulement quand le test les attend. */
export function consommerSorties(): string[] {
  return sorties.splice(0, sorties.length)
}
