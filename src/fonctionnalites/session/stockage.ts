// Stockage du joueur dans le navigateur (ADR 0003). Aucune dependance a Vue : pur et testable.
// `localStorage` est la source de verite ; tout acces est protege (navigation privee, quota, stockage refuse) avec repli
// en memoire, sans message technique : au pire, un rafraichissement redemandera le pseudo.

/** Identifiant secret du joueur (uuid v7 rendu une seule fois par le back). JAMAIS affiche, ecrit en adresse ni journalise. */
export const CLE_JOUEUR = 'sj.joueur'
/** Dernier pseudo accepte par le back, pour pre-remplir le champ. Pas un secret. */
export const CLE_PSEUDO = 'sj.pseudo'

const FORME_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const repli = new Map<string, string>()

export function estUuid(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && FORME_UUID.test(valeur)
}

function lire(cle: string): string | null {
  try {
    const valeur = globalThis.localStorage.getItem(cle)
    if (valeur !== null) return valeur
  } catch {
    // stockage indisponible : on retombe sur la memoire
  }
  return repli.get(cle) ?? null
}

function ecrire(cle: string, valeur: string): void {
  try {
    globalThis.localStorage.setItem(cle, valeur)
    repli.delete(cle)
  } catch {
    repli.set(cle, valeur)
  }
}

function effacer(cle: string): void {
  repli.delete(cle)
  try {
    globalThis.localStorage.removeItem(cle)
  } catch {
    // rien a faire : la memoire est deja vidée
  }
}

/** Remet le repli en memoire a zero (tests uniquement). */
export function reinitialiserRepli(): void {
  repli.clear()
}

/** L'uuid du joueur, ou `null`. Une valeur qui n'a pas la forme d'un uuid est ignoree : elle ne partira jamais dans un en-tete. */
export function lireIdJoueur(): string | null {
  const valeur = lire(CLE_JOUEUR)
  return estUuid(valeur) ? valeur : null
}

async function sousVerrou<T>(action: () => T): Promise<T> {
  const verrous = globalThis.navigator?.locks
  if (verrous) return verrous.request(CLE_JOUEUR, () => action())
  return action()
}

/**
 * Ecrit l'uuid « si absent » et rend la valeur GAGNANTE. Deux onglets qui creent un joueur en meme temps : un seul uuid reste,
 * l'autre onglet adopte celui-la et abandonne le sien (le joueur orphelin expire seul). Sous verrou `navigator.locks` quand il existe.
 */
export async function adopterIdJoueur(candidat: string): Promise<string> {
  if (!estUuid(candidat)) throw new TypeError("Ce n'est pas un uuid")
  return sousVerrou(() => {
    const existant = lireIdJoueur()
    if (existant !== null) return existant
    ecrire(CLE_JOUEUR, candidat)
    return candidat
  })
}

export function effacerIdJoueur(): void {
  effacer(CLE_JOUEUR)
}

export function lireDernierPseudo(): string {
  return lire(CLE_PSEUDO) ?? ''
}

export function ecrireDernierPseudo(pseudo: string): void {
  ecrire(CLE_PSEUDO, pseudo)
}
