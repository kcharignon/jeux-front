import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useSessionStore } from './session'
import { adopterIdJoueur, lireIdJoueur } from './stockage'

const UUID_A = '0193f8a0-0000-7000-8000-00000000000a'
const UUID_B = '0193f8a0-0000-7000-8000-00000000000b'

describe('store session', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("est inconnu tant qu'on n'a pas lu le stockage", () => {
    expect(useSessionStore().statut).toBe('inconnu')
  })

  it('reflete le stockage : anonyme sans uuid, joueur avec', async () => {
    const session = useSessionStore()
    session.synchroniser()
    expect(session.statut).toBe('anonyme')

    await adopterIdJoueur(UUID_A)
    session.synchroniser()
    expect(session.statut).toBe('joueur')
  })

  it("n'oublie le joueur qu'une fois, meme si plusieurs requetes echouent ensemble", async () => {
    // Given un joueur connu
    const session = useSessionStore()
    await adopterIdJoueur(UUID_A)
    session.synchroniser()

    // When dix requetes recoivent 401 avec le meme uuid
    const resultats = Array.from({ length: 10 }, () => session.oublierJoueur(UUID_A))

    // Then un seul traitement a eu lieu : uuid efface, session expiree
    expect(resultats.filter(Boolean)).toHaveLength(1)
    expect(lireIdJoueur()).toBeNull()
    expect(session.statut).toBe('anonyme')
    expect(session.sessionExpiree).toBe(true)
  })

  it("n'efface pas un uuid plus recent que celui de la requete en echec", async () => {
    // Given un 401 qui arrive en retard, pour un ancien uuid, alors qu'un nouveau joueur existe deja
    const session = useSessionStore()
    await adopterIdJoueur(UUID_B)
    session.synchroniser()

    // When on traite ce 401, Then le nouvel uuid reste
    expect(session.oublierJoueur(UUID_A)).toBe(false)
    expect(lireIdJoueur()).toBe(UUID_B)
    expect(session.statut).toBe('joueur')
  })

  it('ignore un 401 de requete sans uuid', () => {
    const session = useSessionStore()
    session.synchroniser()
    expect(session.oublierJoueur(null)).toBe(false)
    expect(session.sessionExpiree).toBe(false)
  })

  it("retire l'indication « session expiree » quand un joueur existe a nouveau", async () => {
    const session = useSessionStore()
    await adopterIdJoueur(UUID_A)
    session.synchroniser()
    session.oublierJoueur(UUID_A)

    await adopterIdJoueur(UUID_B)
    session.synchroniser()

    expect(session.sessionExpiree).toBe(false)
  })
})
