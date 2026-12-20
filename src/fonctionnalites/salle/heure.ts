/** « 22 h 30 », « 9 h », en heure locale du telephone (heure de fermeture d'une salle, d'apres `Salle.expireLe`). */
export function formaterHeure(date: Date): string {
  const heures = date.getHours()
  const minutes = date.getMinutes()
  return minutes === 0 ? `${heures} h` : `${heures} h ${String(minutes).padStart(2, '0')}`
}

/** Heure de fermeture lisible, ou `null` si la date du back est illisible (on n'affiche alors rien). */
export function heureDeFermeture(expireLe: string): string | null {
  const date = new Date(expireLe)
  return Number.isNaN(date.getTime()) ? null : formaterHeure(date)
}
