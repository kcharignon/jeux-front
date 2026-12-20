import { creerClient, type ClientApi } from '../src/api/client'
import type { CodeErreur } from '../src/api/types'
import type { FauxBack } from './faux-back'

// Faux serveur pour les tests de composant (ADR 0007) : chaque route est declaree, un appel NON PREVU fait echouer le test.
export type Gestionnaire = (requete: Request) => Response | Promise<Response>
export type Routes = Record<string, Gestionnaire>

export interface StubApi {
  readonly client: ClientApi
  /** « METHODE /chemin » de chaque appel recu, dans l'ordre. */
  readonly appels: string[]
  /** En-tetes `Authorization` recus, dans l'ordre (pour verifier l'uuid sans jamais l'afficher). */
  readonly autorisations: (string | null)[]
  /** Corps JSON de chaque appel (`null` s'il n'y en avait pas), dans l'ordre : pour verifier ce qui est envoye. */
  readonly corps: unknown[]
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

  return { client: creerClient({ fetch: faux }), appels, autorisations, corps: [] }
}

/** Un client branche sur un faux back complet (tests/faux-back.ts) : memes appels, memes en-tetes, rien d'imprevu accepte. */
export function creerStubFauxBack(back: FauxBack): StubApi {
  const appels: string[] = []
  const autorisations: (string | null)[] = []
  const corpsRecus: unknown[] = []
  const faux: typeof fetch = async (entree, init) => {
    const requete = entree instanceof Request ? entree : new Request(entree, init)
    const chemin = new URL(requete.url).pathname
    appels.push(`${requete.method} ${chemin}`)
    autorisations.push(requete.headers.get('Authorization'))
    if (back.coupureReseau) throw new TypeError('Failed to fetch')
    const texte = await requete.text()
    let corps: unknown = null
    try {
      corps = texte === '' ? null : JSON.parse(texte)
    } catch {
      corps = null
    }
    corpsRecus.push(corps)
    const reponse = back.traiter({
      methode: requete.method,
      chemin,
      authorization: requete.headers.get('Authorization'),
      corps,
    })
    return new Response(reponse.statut === 204 ? null : JSON.stringify(reponse.corps), {
      status: reponse.statut,
      headers: { 'Content-Type': 'application/json', ...reponse.entetes },
    })
  }
  return { client: creerClient({ fetch: faux }), appels, autorisations, corps: corpsRecus }
}
