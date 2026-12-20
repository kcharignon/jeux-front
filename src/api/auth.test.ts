import createClient from 'openapi-fetch'
import { describe, expect, it, vi } from 'vitest'

import { creerMiddlewareAuth } from './auth'
import type { paths } from './schema'

const UUID = '0193f8a0-0000-7000-8000-0000000000aa'

/** Un client dont le faux reseau repond `reponse` et note les en-tetes Authorization recus. */
function monter(options: { id: string | null; reponse?: () => Response; base?: string }) {
  const autorisations: (string | null)[] = []
  const surNonAuthentifie = vi.fn<(id: string | null) => void>()
  const fetchFaux: typeof fetch = async (entree, init) => {
    const requete = entree instanceof Request ? entree : new Request(entree, init)
    autorisations.push(requete.headers.get('Authorization'))
    return (options.reponse ?? (() => new Response(null, { status: 204 })))()
  }
  const client = createClient<paths>({
    baseUrl: options.base ?? globalThis.location.origin,
    fetch: fetchFaux,
  })
  client.use(creerMiddlewareAuth({ lireId: () => options.id, surNonAuthentifie }))
  return { client, autorisations, surNonAuthentifie }
}

const reponseJson = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json' },
  })

describe('middleware Authorization', () => {
  it("ajoute l'uuid en Bearer a une requete /api", async () => {
    const { client, autorisations } = monter({
      id: UUID,
      reponse: () => reponseJson(200, { pseudo: 'Lea', salleCourante: null }),
    })
    await client.GET('/api/v1/moi')
    expect(autorisations).toEqual([`Bearer ${UUID}`])
  })

  it("n'ajoute rien sans uuid", async () => {
    const { client, autorisations } = monter({ id: null })
    await client.GET('/api/v1/moi')
    expect(autorisations).toEqual([null])
  })

  it("ne met pas l'uuid sur POST /joueurs ni sur GET /health", async () => {
    const { client, autorisations } = monter({ id: UUID })
    await client.POST('/api/v1/joueurs', { body: { pseudo: 'Lea' } })
    await client.GET('/api/v1/health')
    expect(autorisations).toEqual([null, null])
  })

  it("n'envoie jamais l'uuid vers une autre origine", async () => {
    const { client, autorisations } = monter({ id: UUID, base: 'https://autre.exemple' })
    await client.GET('/api/v1/moi')
    expect(autorisations).toEqual([null])
  })

  it("signale la fin de session une fois, avec l'uuid qui a servi, sur 401 NON_AUTHENTIFIE", async () => {
    const { client, surNonAuthentifie } = monter({
      id: UUID,
      reponse: () => reponseJson(401, { error: { message: 'NON_AUTHENTIFIE' } }),
    })
    await client.GET('/api/v1/moi')
    expect(surNonAuthentifie).toHaveBeenCalledTimes(1)
    expect(surNonAuthentifie).toHaveBeenCalledWith(UUID)
  })

  it.each([
    ['un 401 sans code du contrat', () => new Response('<html>401</html>', { status: 401 })],
    ["un 401 d'un autre code", () => reponseJson(401, { error: { message: 'ERREUR_INTERNE' } })],
    ['un 429', () => reponseJson(429, { error: { message: 'TROP_DE_REQUETES' } })],
    ['un 500', () => reponseJson(500, { error: { message: 'ERREUR_INTERNE' } })],
    ['un 403', () => reponseJson(403, { error: { message: 'PAS_DANS_LA_SALLE' } })],
  ])('ne met pas fin a la session sur %s', async (_nom, reponse) => {
    const { client, surNonAuthentifie } = monter({ id: UUID, reponse })
    await client.GET('/api/v1/moi')
    expect(surNonAuthentifie).not.toHaveBeenCalled()
  })

  it('ne touche a rien sur une coupure reseau', async () => {
    const surNonAuthentifie = vi.fn<(id: string | null) => void>()
    const client = createClient<paths>({
      baseUrl: globalThis.location.origin,
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
    })
    client.use(creerMiddlewareAuth({ lireId: () => UUID, surNonAuthentifie }))
    await expect(client.GET('/api/v1/moi')).rejects.toThrow(TypeError)
    expect(surNonAuthentifie).not.toHaveBeenCalled()
  })
})
