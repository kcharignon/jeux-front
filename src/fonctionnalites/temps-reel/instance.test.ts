import { afterEach, describe, expect, it, vi } from 'vitest'

import { FauxBack } from '../../../tests/faux-back'
import { creerStubFauxBack } from '../../../tests/stub-api'
import { creerMiddlewareAuth } from '../../api/auth'
import { definirClientApi } from '../../api/instance'
import { CLE_JOUEUR, lireIdJoueur } from '../session/stockage'
import {
  adresseTempsReel,
  definirTempsReel,
  fabriqueNavigateur,
  tempsReel,
  type FabriqueTempsReel,
} from './instance'

afterEach(() => {
  definirTempsReel(null)
  definirClientApi(null)
  vi.unstubAllGlobals()
})

describe('adresseTempsReel', () => {
  it('prend l’origine de la page : ws en http, wss en https', () => {
    expect(adresseTempsReel({ protocol: 'http:', host: 'localhost:18173' }, undefined)).toBe(
      'ws://localhost:18173/ws',
    )
    expect(adresseTempsReel({ protocol: 'https:', host: 'soiree-jeux.kantin.eu' }, undefined)).toBe(
      'wss://soiree-jeux.kantin.eu/ws',
    )
  })

  it('une adresse donnee (VITE_TEMPS_REEL_URL) l’emporte, une adresse vide ne compte pas', () => {
    const origine = { protocol: 'https:', host: 'soiree-jeux.kantin.eu' }
    expect(adresseTempsReel(origine, 'ws://autre:18081/ws')).toBe('ws://autre:18081/ws')
    expect(adresseTempsReel(origine, '')).toBe('wss://soiree-jeux.kantin.eu/ws')
  })
})

describe('la fabrique installee', () => {
  it('est absente par defaut, et se remplace', () => {
    expect(tempsReel()).toBeNull()
    const fabrique: FabriqueTempsReel = {
      url: 'ws://test/ws',
      creerSocket: vi.fn<FabriqueTempsReel['creerSocket']>(),
      demanderTicket: vi.fn<FabriqueTempsReel['demanderTicket']>(),
    }
    definirTempsReel(fabrique)
    expect(tempsReel()).toBe(fabrique)
    definirTempsReel(null)
    expect(tempsReel()).toBeNull()
  })
})

describe('fabriqueNavigateur', () => {
  it('ouvre un vrai WebSocket a l’adresse de la page', () => {
    const ouverts: string[] = []
    class FauxNavigateurWebSocket {
      constructor(url: string) {
        ouverts.push(url)
      }
    }
    vi.stubGlobal('WebSocket', FauxNavigateurWebSocket)
    const fabrique = fabriqueNavigateur()
    expect(fabrique.url).toMatch(/^wss?:\/\/.+\/ws$/)
    fabrique.creerSocket(fabrique.url)
    expect(ouverts).toEqual([fabrique.url])
  })

  it('demande un ticket neuf a chaque fois, avec l’uuid du joueur', async () => {
    const back = new FauxBack()
    const uuid = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, uuid)
    const stub = creerStubFauxBack(back)
    // Comme l'application : le middleware est le seul a mettre l'uuid dans la requete
    stub.client.use(
      creerMiddlewareAuth({ lireId: lireIdJoueur, surNonAuthentifie: () => undefined }),
    )
    definirClientApi(stub.client)
    const fabrique = fabriqueNavigateur()
    const premier = await fabrique.demanderTicket()
    const second = await fabrique.demanderTicket()
    expect(premier).toMatch(/^[\w-]{43}$/)
    expect(second).not.toBe(premier)
    expect(stub.appels).toEqual(['POST /api/v1/realtime/tickets', 'POST /api/v1/realtime/tickets'])
    expect(stub.autorisations).toEqual([`Bearer ${uuid}`, `Bearer ${uuid}`])
  })
})
