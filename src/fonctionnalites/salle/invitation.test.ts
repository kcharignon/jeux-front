import { afterEach, describe, expect, it, vi } from 'vitest'

import { copierCode, copierLien, inviter, lienInvitation } from './invitation'

afterEach(() => {
  vi.unstubAllGlobals()
})

function navigateur(options: { share?: () => Promise<void>; ecrire?: () => Promise<void> }) {
  vi.stubGlobal('navigator', {
    ...(options.share
      ? { share: vi.fn<(donnees: ShareData) => Promise<void>>(options.share) }
      : {}),
    clipboard: {
      writeText: vi.fn<(texte: string) => Promise<void>>(
        options.ecrire ?? (() => Promise.resolve()),
      ),
    },
  })
  return globalThis.navigator
}

describe('lienInvitation', () => {
  it("compose l'adresse du site et le code, sans rien d'autre", () => {
    expect(lienInvitation('K7M2QX', 'https://soiree-jeux.kantin.eu')).toBe(
      'https://soiree-jeux.kantin.eu/salle/K7M2QX',
    )
  })

  it("prend l'origine de la page par defaut", () => {
    expect(lienInvitation('K7M2QX')).toBe(`${globalThis.location.origin}/salle/K7M2QX`)
  })
})

describe('inviter', () => {
  it('ouvre le partage du telephone avec le lien, le titre et le texte', async () => {
    const nav = navigateur({ share: () => Promise.resolve() })
    expect(await inviter('K7M2QX')).toBe('partage')
    expect(nav.share).toHaveBeenCalledWith({
      title: 'Soirée jeux',
      text: 'Rejoins-moi dans ma salle.',
      url: `${globalThis.location.origin}/salle/K7M2QX`,
    })
    expect(nav.clipboard.writeText).not.toHaveBeenCalled()
  })

  it('ne dit pas « erreur » quand le joueur ferme la feuille de partage', async () => {
    const nav = navigateur({
      share: () => Promise.reject(new DOMException('annule', 'AbortError')),
    })
    expect(await inviter('K7M2QX')).toBe('annule')
    expect(nav.clipboard.writeText).not.toHaveBeenCalled()
  })

  it("copie le lien quand le partage natif n'existe pas", async () => {
    const nav = navigateur({})
    expect(await inviter('K7M2QX')).toBe('copie')
    expect(nav.clipboard.writeText).toHaveBeenCalledWith(
      `${globalThis.location.origin}/salle/K7M2QX`,
    )
  })

  it('copie aussi quand le partage echoue pour une autre raison', async () => {
    navigateur({ share: () => Promise.reject(new DOMException('non', 'NotAllowedError')) })
    expect(await inviter('K7M2QX')).toBe('copie')
  })

  it('dit « refuse » quand la copie est refusee : le lien sera montre pour une copie a la main', async () => {
    navigateur({ ecrire: () => Promise.reject(new DOMException('non', 'NotAllowedError')) })
    expect(await inviter('K7M2QX')).toBe('refuse')
    expect(await copierLien('https://x.test/salle/K7M2QX')).toBe(false)
  })
})

describe('copierCode', () => {
  it('copie le code seul, en majuscules et sans espace (ni lien, ni titre)', async () => {
    const nav = navigateur({})
    expect(await copierCode('K7M2QX')).toBe(true)
    expect(await copierCode(' k7m 2qx ')).toBe(true)
    expect(nav.clipboard.writeText).toHaveBeenNthCalledWith(1, 'K7M2QX')
    expect(nav.clipboard.writeText).toHaveBeenNthCalledWith(2, 'K7M2QX')
  })

  it('dit faux quand le presse-papiers refuse : le code sera montre pour une copie a la main', async () => {
    navigateur({ ecrire: () => Promise.reject(new DOMException('non', 'NotAllowedError')) })
    expect(await copierCode('K7M2QX')).toBe(false)
  })

  it("dit faux quand le navigateur n'a pas de presse-papiers", async () => {
    vi.stubGlobal('navigator', {})
    expect(await copierCode('K7M2QX')).toBe(false)
  })
})
