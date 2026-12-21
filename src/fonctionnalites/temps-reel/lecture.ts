// Les petits verificateurs du lecteur de messages (protocole.ts, protocolePartie.ts) : un message du serveur ne fait jamais
// planter le client, il est lu champ par champ ou jete.

export type Objet = Record<string, unknown>
export const estObjet = (valeur: unknown): valeur is Objet =>
  typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur)
export const estTexte = (valeur: unknown): valeur is string => typeof valeur === 'string'
export const estEntier = (valeur: unknown): valeur is number =>
  typeof valeur === 'number' && Number.isSafeInteger(valeur) && valeur >= 0
/** Identifiant PUBLIC d'un membre : 8 caracteres de l'alphabet des codes (jamais l'uuid d'un joueur, qui n'y entre pas). */
export const estIdMembre = (valeur: unknown): valeur is string =>
  typeof valeur === 'string' && /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/.test(valeur)
/** Code de salle : 6 caracteres de l'alphabet des codes. */
export const estCodeSalle = (valeur: unknown): valeur is string =>
  typeof valeur === 'string' && /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/.test(valeur)
export const estListeDIds = (valeur: unknown): valeur is string[] =>
  Array.isArray(valeur) && valeur.every(estIdMembre)
/** Identifiant d'une partie : un uuid (celui de `Salle.partie.id`, PAS celui d'un joueur). */
export const estIdPartie = (valeur: unknown): valeur is string =>
  typeof valeur === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valeur)
