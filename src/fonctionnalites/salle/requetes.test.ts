import { QueryClient } from '@tanstack/vue-query'
import { describe, expect, it } from 'vitest'

import type { Moi, Salle } from '../../api/types'
import { clesSalle, enregistrerSalle, oublierSalle } from './requetes'

function salle(code: string): Salle {
  return {
    code,
    capacite: 8,
    expireLe: '2026-12-20T21:30:00+00:00',
    seq: 1,
    joueurs: [{ id: 'LEA2LEA2', pseudo: 'Léa', estHote: true, estMoi: true }],
    partie: null,
  }
}

describe('enregistrerSalle', () => {
  it('ecrit la salle et la met comme salle courante de `moi`, sans rappel', () => {
    const client = new QueryClient()
    client.setQueryData<Moi>(['moi'], { pseudo: 'Léa', salleCourante: null })
    enregistrerSalle(client, salle('K7M2QX'))
    expect(client.getQueryData(clesSalle.detail('K7M2QX'))).toEqual(salle('K7M2QX'))
    expect(client.getQueryData<Moi>(['moi'])?.salleCourante?.code).toBe('K7M2QX')
    expect(client.getQueryData<Moi>(['moi'])?.pseudo).toBe('Léa')
  })

  it("oublie la salle d'avant quand on en rejoint une autre", () => {
    const client = new QueryClient()
    client.setQueryData(clesSalle.detail('P4R8TN'), salle('P4R8TN'))
    client.setQueryData<Moi>(['moi'], { pseudo: 'Léa', salleCourante: salle('P4R8TN') })
    enregistrerSalle(client, salle('K7M2QX'))
    expect(client.getQueryData(clesSalle.detail('P4R8TN'))).toBeUndefined()
  })

  it("relit `moi` quand il n'est pas en cache", () => {
    const client = new QueryClient()
    enregistrerSalle(client, salle('K7M2QX'))
    expect(client.getQueryState(['moi'])?.isInvalidated).not.toBe(false)
    expect(client.getQueryData(clesSalle.detail('K7M2QX'))).toBeDefined()
  })
})

describe('oublierSalle', () => {
  it('vide la salle courante et efface la salle du cache', () => {
    const client = new QueryClient()
    client.setQueryData(clesSalle.detail('K7M2QX'), salle('K7M2QX'))
    client.setQueryData<Moi>(['moi'], { pseudo: 'Léa', salleCourante: salle('K7M2QX') })
    oublierSalle(client, 'K7M2QX')
    expect(client.getQueryData<Moi>(['moi'])?.salleCourante).toBeNull()
    expect(client.getQueryData(clesSalle.detail('K7M2QX'))).toBeUndefined()
  })

  it("ne cree rien quand `moi` n'est pas la", () => {
    const client = new QueryClient()
    oublierSalle(client, 'K7M2QX')
    expect(client.getQueryData(['moi'])).toBeUndefined()
  })
})
