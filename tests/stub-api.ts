import { creerClient, type ClientApi } from '../src/api/client'
import type { CodeErreur } from '../src/api/types'

// Faux serveur pour les tests de composant (ADR 0007) : chaque route est declaree, un appel NON PREVU fait echouer le test.
export type Gestionnaire = (requete: Request) => Response | Promise<Response>
export type Routes = Record<string, Gestionnaire>

export interface StubApi {
  readonly client: ClientApi
  /** « METHODE /chemin » de chaque appel recu, dans l'ordre. */
  readonly appels: string[]
  /** En-tetes `Authorization` recus, dans l'ordre (pour verifier l'uuid sans jamais l'afficher). */
  readonly autorisations: (string | null)[]
}

export function reponseJson(
  statut: number,
  corps: unknown,
  entetes: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json', ...entetes },
  })
}

export function reponseErreur(
  statut: number,
  code: CodeErreur,
  entetes: Record<string, string> = {},
): Response {
  return reponseJson(statut, { error: { message: code } }, entetes)
}

export function sansContenu(): Response {
  return new Response(null, { status: 204 })
}

export function creerStubApi(routes: Routes): StubApi {
  const appels: string[] = []
  const autorisations: (string | null)[] = []

  const faux: typeof fetch = async (entree, init) => {
    const requete = entree instanceof Request ? entree : new Request(entree, init)
    const cle = `${requete.method} ${new URL(requete.url).pathname}`
    appels.push(cle)
    autorisations.push(requete.headers.get('Authorization'))
    const gestionnaire = routes[cle]
    if (!gestionnaire) {
      throw new Error(`Appel d'API non prevu dans le test : ${cle}`)
    }
    return gestionnaire(requete)
  }

  return { client: creerClient({ fetch: faux }), appels, autorisations }
}
