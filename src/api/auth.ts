import type { Middleware } from 'openapi-fetch'

// Middleware du client REST : c'est le SEUL endroit qui ecrit l'uuid du joueur dans une requete (ADR 0003 point 2).
export interface OptionsAuth {
  /** Lit l'uuid dans le stockage, a chaque requete. */
  lireId: () => string | null
  /** Appele quand le back repond 401 NON_AUTHENTIFIE ; recoit l'uuid qui a servi (jamais rejoue, jamais affiche). */
  surNonAuthentifie: (idUtilise: string | null) => void
  /** Origine de l'application (par defaut celle de la page) : rien n'est envoye ailleurs. */
  origine?: string
}

const SANS_UUID = [
  ['POST', '/api/v1/joueurs'],
  ['GET', '/api/v1/health'],
] as const

function recevraLUuid(requete: Request, origine: string): boolean {
  const url = new URL(requete.url)
  if (url.origin !== origine || !url.pathname.startsWith('/api/')) return false
  return !SANS_UUID.some(
    ([methode, chemin]) => requete.method === methode && url.pathname === chemin,
  )
}

function idPorte(requete: Request): string | null {
  const entete = requete.headers.get('Authorization')
  return entete?.startsWith('Bearer ') ? entete.slice('Bearer '.length) : null
}

export function creerMiddlewareAuth(options: OptionsAuth): Middleware {
  const origine = () => options.origine ?? globalThis.location?.origin ?? 'http://localhost'
  return {
    onRequest({ request }) {
      if (!recevraLUuid(request, origine())) return undefined
      const id = options.lireId()
      if (id !== null) request.headers.set('Authorization', `Bearer ${id}`)
      return request
    },
    async onResponse({ request, response }) {
      if (response.status !== 401 || !recevraLUuid(request, origine())) return undefined
      const corps: unknown = await response
        .clone()
        .json()
        .catch(() => null)
      const code =
        typeof corps === 'object' && corps !== null && 'error' in corps
          ? (corps.error as { message?: unknown } | null)?.message
          : undefined
      // Seul le code du contrat met fin a la session : un 401 d'un intermediaire ne doit pas effacer l'uuid.
      if (code === 'NON_AUTHENTIFIE') options.surNonAuthentifie(idPorte(request))
      return undefined
    },
  }
}
