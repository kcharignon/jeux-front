import { afterEach, describe, expect, it } from 'vitest'

import { creerStubApi } from '../../tests/stub-api'
import { clientApi, definirClientApi } from './instance'

describe('clientApi', () => {
  afterEach(() => definirClientApi(null))

  it('rend toujours le meme client', () => {
    // Given aucun client defini, When on le demande deux fois, Then c'est le meme
    expect(clientApi()).toBe(clientApi())
  })

  it('rend le client defini par un test', () => {
    // Given un faux client, When on le definit, Then il remplace le vrai
    const stub = creerStubApi({})
    definirClientApi(stub.client)
    expect(clientApi()).toBe(stub.client)
  })
})
