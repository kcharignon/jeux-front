import { creerClient, type ClientApi } from './client'

// Un seul client pour toute l'application. Les tests le remplacent par un faux (`definirClientApi`).
let courant: ClientApi | null = null

export function clientApi(): ClientApi {
  courant ??= creerClient()
  return courant
}

export function definirClientApi(client: ClientApi | null): void {
  courant = client
}
