import { describe, expect, it } from 'vitest'

import { creerStubApi, reponseErreur, reponseJson, sansContenu } from '../../tests/stub-api'
import { unwrap } from './client'
import { ErreurApi, estCodeErreur } from './erreurs'
import type { Moi, Salle } from './types'

const salle: Salle = {
  code: 'K7M2QX',
  capacite: 8,
  expireLe: '2026-12-20T21:30:00+00:00',
  seq: 1,
  joueurs: [{ id: 'LEA2LEA2', pseudo: 'Lea', estHote: true, estMoi: true }],
  partie: null,
}

describe('unwrap', () => {
  it('rend les donnees typees par le contrat', async () => {
    // Given un back qui rend le joueur avec sa salle
    const moi: Moi = { pseudo: 'Lea', salleCourante: salle }
    const stub = creerStubApi({ 'GET /api/v1/moi': () => reponseJson(200, moi) })

    // When on lit /moi
    const resultat = await unwrap(stub.client.GET('/api/v1/moi'))

    // Then la salle courante est la salle du contrat (nullable + allOf bien generes)
    expect(resultat.salleCourante?.joueurs[0]?.estHote).toBe(true)
    expect(resultat.salleCourante?.code).toBe('K7M2QX')
  })

  it('accepte une reponse 204 sans contenu', async () => {
    // Given un back qui repond 204 a quitter
    const stub = creerStubApi({ 'POST /api/v1/salles/K7M2QX/quitter': sansContenu })

    // When on quitte
    const resultat = await unwrap(
      stub.client.POST('/api/v1/salles/{code}/quitter', { params: { path: { code: 'K7M2QX' } } }),
    )

    // Then il n'y a rien a lire et aucune erreur
    expect(resultat).toBeUndefined()
  })

  it('transforme un refus du back en erreur portant son code en francais', async () => {
    // Given un back qui refuse : la salle est pleine
    const stub = creerStubApi({
      'POST /api/v1/salles/K7M2QX/rejoindre': () => reponseErreur(409, 'SALLE_PLEINE'),
    })

    // When on rejoint, Then l'erreur porte le code et le statut
    const erreur = await unwrap(
      stub.client.POST('/api/v1/salles/{code}/rejoindre', { params: { path: { code: 'K7M2QX' } } }),
    ).catch((e: unknown) => e)
    expect(erreur).toBeInstanceOf(ErreurApi)
    expect(erreur).toMatchObject({ code: 'SALLE_PLEINE', statut: 409, reessayerDans: null })
  })

  it('lit Retry-After sur un 429', async () => {
    // Given un back qui limite le debit
    const stub = creerStubApi({
      'GET /api/v1/moi': () => reponseErreur(429, 'TROP_DE_REQUETES', { 'Retry-After': '12' }),
    })

    // When on lit, Then l'attente est portee par l'erreur
    const erreur = await unwrap(stub.client.GET('/api/v1/moi')).catch((e: unknown) => e)
    expect(erreur).toMatchObject({ code: 'TROP_DE_REQUETES', statut: 429, reessayerDans: 12 })
  })

  it('ignore un Retry-After illisible', async () => {
    const stub = creerStubApi({
      'GET /api/v1/moi': () => reponseErreur(429, 'TROP_DE_REQUETES', { 'Retry-After': 'bientot' }),
    })
    const erreur = await unwrap(stub.client.GET('/api/v1/moi')).catch((e: unknown) => e)
    expect(erreur).toMatchObject({ reessayerDans: null })
  })

  it("rend INCONNU quand la reponse d'erreur n'est pas celle du contrat", async () => {
    // Given un proxy qui rend une page d'erreur au lieu du JSON du back
    const stub = creerStubApi({
      'GET /api/v1/moi': () => new Response('<html>Bad Gateway</html>', { status: 502 }),
    })

    // When on lit, Then le code est INCONNU et le statut est garde
    const erreur = await unwrap(stub.client.GET('/api/v1/moi')).catch((e: unknown) => e)
    expect(erreur).toMatchObject({ code: 'INCONNU', statut: 502 })
  })

  it('rend INCONNU pour un code que le contrat ne connait pas', async () => {
    const stub = creerStubApi({
      'GET /api/v1/moi': () => reponseJson(418, { error: { message: 'THEIERE' } }),
    })
    const erreur = await unwrap(stub.client.GET('/api/v1/moi')).catch((e: unknown) => e)
    expect(erreur).toMatchObject({ code: 'INCONNU', statut: 418 })
  })

  it('rend RESEAU quand le serveur ne repond pas', async () => {
    // Given un reseau coupe (fetch lance une TypeError)
    const stub = creerStubApi({
      'GET /api/v1/moi': () => {
        throw new TypeError('Failed to fetch')
      },
    })

    // When on lit, Then l'erreur est RESEAU, sans statut
    const erreur = await unwrap(stub.client.GET('/api/v1/moi')).catch((e: unknown) => e)
    expect(erreur).toMatchObject({ code: 'RESEAU', statut: null })
  })

  it("laisse voir un appel que le test n'a pas prevu", async () => {
    const stub = creerStubApi({})
    const erreur = await unwrap(stub.client.GET('/api/v1/moi')).catch((e: unknown) => e)
    // Le faux serveur lance : l'appel imprevu est visible dans les appels et devient une erreur reseau
    expect(erreur).toMatchObject({ code: 'RESEAU' })
    expect(stub.appels).toEqual(['GET /api/v1/moi'])
  })
})

describe('estCodeErreur', () => {
  it('reconnait les codes du contrat et refuse le reste', () => {
    expect(estCodeErreur('SALLE_PLEINE')).toBe(true)
    expect(estCodeErreur('salle_pleine')).toBe(false)
    expect(estCodeErreur(42)).toBe(false)
  })
})

describe('unwrap et les erreurs deja typees', () => {
  it('laisse passer une ErreurApi levee par un middleware', async () => {
    // Given une requete qui echoue deja avec une ErreurApi (ex. un middleware qui a deja decide)
    const requete = Promise.reject(new ErreurApi('NON_AUTHENTIFIE', 401))

    // When on l'attend, Then l'erreur n'est pas transformee en RESEAU
    const erreur = await unwrap(requete as never).catch((e: unknown) => e)
    expect(erreur).toMatchObject({ code: 'NON_AUTHENTIFIE', statut: 401 })
  })
})
