import createClient, { type Client } from 'openapi-fetch'

import { ErreurApi, erreurDepuisReponse } from './erreurs'
import type { paths } from './schema'

export type ClientApi = Client<paths>

/**
 * Client REST type par le contrat. Meme origine que la page (le serveur de dev relaie /api, en production la bordure aussi) :
 * pas de CORS, pas d'adresse de back en dur (ADR 0008).
 */
export function creerClient(options: { fetch?: typeof fetch } = {}): ClientApi {
  return createClient<paths>({
    baseUrl: globalThis.location?.origin ?? 'http://localhost',
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
}

type ResultatOpenapi = { response: Response; data?: unknown; error?: unknown }

/** Les donnees du cas « succes » d'un resultat openapi-fetch (celui dont `error` est absent). */
type DonneesDuSucces<R extends ResultatOpenapi> = Extract<R, { error?: undefined }>['data']

/**
 * Attend une requete du client et rend ses donnees, ou lance une `ErreurApi` portant le code du contrat.
 * Une coupure reseau (aucune reponse) devient `RESEAU`. Une reponse d'erreur que le contrat ne decrit pas devient `INCONNU`.
 */
export async function unwrap<R extends ResultatOpenapi>(
  requete: Promise<R>,
): Promise<DonneesDuSucces<R>> {
  let resultat: R
  try {
    resultat = await requete
  } catch (cause) {
    if (cause instanceof ErreurApi) throw cause
    throw new ErreurApi('RESEAU', null)
  }
  if (resultat.error !== undefined || !resultat.response.ok) {
    throw erreurDepuisReponse(resultat.error, resultat.response)
  }
  return resultat.data as DonneesDuSucces<R>
}
