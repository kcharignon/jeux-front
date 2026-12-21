import { estCodeSalleValide } from '../salle/code'

/**
 * Destination a retrouver apres le choix du pseudo (parametre `retour`). N'accepte QU'UN chemin interne connu :
 * `/` ou `/salle/<code valide>`. Tout le reste (adresse complete, `//`, schema, `..`, code mal forme) retombe sur `/` :
 * pas de redirection ouverte (ADR 0003 point 7).
 */
export function nettoyerCheminRetour(brut: unknown): string {
  const valeur = Array.isArray(brut) ? brut[0] : brut
  if (typeof valeur !== 'string') return '/'
  // L'ecran de jeu d'une salle (`/salle/<code>/jeu`) ramene a la salle : on y entre par la salle, jamais directement dans le jeu.
  const correspondance = /^\/salle\/([^/?#\\]{6})(?:\/jeu)?$/.exec(valeur)
  const code = correspondance?.[1]?.toUpperCase()
  return code !== undefined && estCodeSalleValide(code) ? `/salle/${code}` : '/'
}

/** Code de la salle visee par un chemin de retour, ou `null` (pour dire « Tu es invite dans la salle … »). */
export function codeDuCheminRetour(chemin: string): string | null {
  const correspondance = /^\/salle\/([A-Z0-9]{6})$/.exec(chemin)
  return correspondance?.[1] ?? null
}
