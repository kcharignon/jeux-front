import { fr } from './fr'

type Feuilles<T, Prefixe extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefixe}${K}`
    : Feuilles<T[K], `${Prefixe}${K}.`>
}[keyof T & string]

/** Toutes les cles de texte existantes, verifiees a la compilation. */
export type CleTexte = Feuilles<typeof fr>

export type ParametresTexte = Readonly<Record<string, string | number>>

/** Remplace `{nom}` par la valeur du parametre ; un parametre absent fait un `console.warn`. */
export function interpoler(modele: string, parametres: ParametresTexte): string {
  return modele.replace(/\{(\w+)\}/g, (repere, nom: string) => {
    const valeur = parametres[nom]
    if (valeur === undefined) {
      console.warn(`[i18n] parametre « ${nom} » absent dans « ${modele} »`)
      return repere
    }
    return String(valeur)
  })
}

/** Rend le texte d'une cle. Une cle absente fait un `console.warn` (donc echoue un test). */
export function t(cle: CleTexte, parametres: ParametresTexte = {}): string {
  let courant: unknown = fr
  for (const morceau of cle.split('.')) {
    courant =
      typeof courant === 'object' && courant !== null
        ? (courant as Record<string, unknown>)[morceau]
        : undefined
  }
  if (typeof courant !== 'string') {
    console.warn(`[i18n] cle de texte absente : ${cle}`)
    return cle
  }
  return interpoler(courant, parametres)
}
