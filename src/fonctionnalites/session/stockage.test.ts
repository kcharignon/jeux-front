// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  CLE_JOUEUR,
  CLE_PSEUDO,
  adopterIdJoueur,
  ecrireDernierPseudo,
  effacerIdJoueur,
  estUuid,
  lireDernierPseudo,
  lireIdJoueur,
  reinitialiserRepli,
} from './stockage'

const UUID_A = '0193f8a0-0000-7000-8000-00000000000a'
const UUID_B = '0193f8a0-0000-7000-8000-00000000000b'

function faireStockage() {
  const contenu = new Map<string, string>()
  return {
    contenu,
    getItem: (cle: string) => contenu.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => void contenu.set(cle, valeur),
    removeItem: (cle: string) => void contenu.delete(cle),
  }
}

describe('stockage du joueur', () => {
  let stockage: ReturnType<typeof faireStockage>

  beforeEach(() => {
    reinitialiserRepli()
    stockage = faireStockage()
    vi.stubGlobal('localStorage', stockage)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("utilise exactement les deux cles de l'ADR 0003", () => {
    expect(CLE_JOUEUR).toBe('sj.joueur')
    expect(CLE_PSEUDO).toBe('sj.pseudo')
  })

  it("n'ecrit l'uuid que s'il est absent et rend le gagnant", async () => {
    // Given un premier uuid adopte
    expect(await adopterIdJoueur(UUID_A)).toBe(UUID_A)

    // When un second candidat arrive (autre onglet), Then le premier reste et c'est lui qui est rendu
    expect(await adopterIdJoueur(UUID_B)).toBe(UUID_A)
    expect(lireIdJoueur()).toBe(UUID_A)
    expect([...stockage.contenu.keys()]).toEqual([CLE_JOUEUR])
  })

  it('passe par un verrou navigator.locks quand il existe', async () => {
    const request = vi.fn<(nom: string, action: () => unknown) => Promise<unknown>>(
      (_nom, action) => Promise.resolve(action()),
    )
    vi.stubGlobal('navigator', { locks: { request } })
    await adopterIdJoueur(UUID_A)
    expect(request).toHaveBeenCalledWith(CLE_JOUEUR, expect.any(Function))
  })

  it("refuse d'adopter ce qui n'est pas un uuid", async () => {
    await expect(adopterIdJoueur('pas-un-uuid')).rejects.toThrow(TypeError)
    expect(lireIdJoueur()).toBeNull()
  })

  it("ignore une valeur stockee qui n'a pas la forme d'un uuid (elle ne partira jamais dans un en-tete)", () => {
    stockage.contenu.set(CLE_JOUEUR, 'abc\r\nX-Evil: 1')
    expect(lireIdJoueur()).toBeNull()
  })

  it("efface l'uuid et garde le dernier pseudo", async () => {
    await adopterIdJoueur(UUID_A)
    ecrireDernierPseudo('Léa')

    effacerIdJoueur()

    expect(lireIdJoueur()).toBeNull()
    expect(lireDernierPseudo()).toBe('Léa')
  })

  it("rend un pseudo vide quand aucun n'a ete garde", () => {
    expect(lireDernierPseudo()).toBe('')
  })

  it("retombe sur la memoire quand le navigateur refuse le stockage, sans lever d'erreur", async () => {
    // Given un stockage qui jette a chaque acces (navigation privee, quota)
    const jette = () => {
      throw new DOMException('refuse', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: jette, setItem: jette, removeItem: jette })

    // When on adopte, relit puis efface
    expect(await adopterIdJoueur(UUID_A)).toBe(UUID_A)
    ecrireDernierPseudo('Tom')

    // Then tout marche en memoire
    expect(lireIdJoueur()).toBe(UUID_A)
    expect(lireDernierPseudo()).toBe('Tom')
    effacerIdJoueur()
    expect(lireIdJoueur()).toBeNull()
  })

  it("reconnait la forme d'un uuid", () => {
    expect(estUuid(UUID_A)).toBe(true)
    expect(estUuid(42)).toBe(false)
    expect(estUuid('0193f8a0')).toBe(false)
  })
})
