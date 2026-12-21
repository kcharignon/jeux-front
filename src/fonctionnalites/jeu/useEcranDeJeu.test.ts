import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'

import type { Salle } from '../../api/types'
import { useEcranDeJeu } from './useEcranDeJeu'

const PARTIE_A = { jeu: 'dessine-des-mots', id: '0193f8a0-0000-7000-8000-00000000000a' }
const PARTIE_B = { jeu: 'dessine-des-mots', id: '0193f8a0-0000-7000-8000-00000000000b' }

function salle(partie: Salle['partie'] = null): Salle {
  return {
    code: 'K7M2QX',
    capacite: 8,
    expireLe: '2026-12-21T20:00:00+00:00',
    seq: 1,
    joueurs: [{ id: 'MEMB0001', pseudo: 'Léa', estHote: true, estMoi: true }],
    partie,
  }
}

function monter(depart: { salle: Salle | null; pret?: boolean; surJeu?: boolean }) {
  const laSalle = ref<Salle | null>(depart.salle)
  const pret = ref(depart.pret ?? true)
  const surJeu = ref(depart.surJeu ?? false)
  const aller = vi.fn<(ecran: 'salle' | 'jeu', maniere: 'push' | 'replace') => void>()
  // Comme la page : aller change l'adresse, donc `surEcranDeJeu`
  aller.mockImplementation((ecran) => {
    surJeu.value = ecran === 'jeu'
  })
  const portee = effectScope()
  const resultat = portee.run(() =>
    useEcranDeJeu({ salle: laSalle, pret, surEcranDeJeu: surJeu, aller }),
  )!
  return { ...resultat, salle: laSalle, pret, surJeu, aller, arreter: () => portee.stop() }
}

async function changer(action: () => void) {
  action()
  await nextTick()
  await flushPromises()
}

describe('useEcranDeJeu', () => {
  it('a l’arrivee, une partie en cours amene a l’ecran de jeu (remplacement, pas empilement)', () => {
    const m = monter({ salle: salle(PARTIE_A) })
    expect(m.aller).toHaveBeenCalledExactlyOnceWith('jeu', 'replace')
    expect(m.ecran.value).toBe('jeu')
    m.arreter()
  })

  it('a l’arrivee sur l’adresse du jeu sans partie, ramene a la salle', () => {
    const m = monter({ salle: salle(), surJeu: true })
    expect(m.aller).toHaveBeenCalledExactlyOnceWith('salle', 'replace')
    expect(m.ecran.value).toBe('salle')
    m.arreter()
  })

  it('a l’arrivee, une salle libre sur l’adresse de la salle ne bouge pas', () => {
    const m = monter({ salle: salle() })
    expect(m.aller).not.toHaveBeenCalled()
    expect(m.ecran.value).toBe('salle')
    m.arreter()
  })

  it('n’agit pas tant que la salle n’est pas connue ou que le joueur n’est pas installe', async () => {
    const m = monter({ salle: null, pret: false })
    expect(m.aller).not.toHaveBeenCalled()
    await changer(() => {
      m.salle.value = salle(PARTIE_A)
    })
    expect(m.aller).not.toHaveBeenCalled()
    await changer(() => {
      m.pret.value = true
    })
    expect(m.aller).toHaveBeenCalledExactlyOnceWith('jeu', 'replace')
    m.arreter()
  })

  it('une partie lancee pendant qu’on est dans la salle amene a l’ecran de jeu', async () => {
    const m = monter({ salle: salle() })
    await changer(() => {
      m.salle.value = salle(PARTIE_A)
    })
    expect(m.aller).toHaveBeenCalledExactlyOnceWith('jeu', 'push')
    expect(m.ecran.value).toBe('jeu')
    m.arreter()
  })

  it('le retour a la salle est un choix : une partie en cours ne reprend pas le joueur', async () => {
    const m = monter({ salle: salle(PARTIE_A) })
    m.aller.mockClear()
    await changer(() => {
      m.surJeu.value = false
    })
    // Une mise a jour de la salle (arrivee d'un joueur) ne le renvoie pas au jeu non plus
    await changer(() => {
      m.salle.value = { ...salle(PARTIE_A), seq: 2 }
    })
    expect(m.aller).not.toHaveBeenCalled()
    expect(m.ecran.value).toBe('salle')
    m.arreter()
  })

  it('une partie qui finit sous les yeux du joueur le laisse sur « fin », avec le jeu a rejouer', async () => {
    const m = monter({ salle: salle(PARTIE_A) })
    await changer(() => {
      m.salle.value = salle()
    })
    expect(m.ecran.value).toBe('fin')
    expect(m.jeuTermine.value).toBe('dessine-des-mots')
    // Sortir de l'ecran de jeu efface la fin
    await changer(() => {
      m.surJeu.value = false
    })
    expect(m.ecran.value).toBe('salle')
    expect(m.jeuTermine.value).toBeNull()
    m.arreter()
  })

  it('une partie qui finit pendant qu’on est dans la salle ne montre pas « fin »', async () => {
    const m = monter({ salle: salle(PARTIE_A) })
    await changer(() => {
      m.surJeu.value = false
    })
    await changer(() => {
      m.salle.value = salle()
    })
    expect(m.ecran.value).toBe('salle')
    expect(m.jeuTermine.value).toBeNull()
    m.arreter()
  })

  it('« Rejouer » : une nouvelle partie sur l’ecran « fin » reste sur l’ecran de jeu, sans navigation', async () => {
    const m = monter({ salle: salle(PARTIE_A) })
    await changer(() => {
      m.salle.value = salle()
    })
    m.aller.mockClear()
    await changer(() => {
      m.salle.value = salle(PARTIE_B)
    })
    expect(m.aller).not.toHaveBeenCalled()
    expect(m.ecran.value).toBe('jeu')
    expect(m.jeuTermine.value).toBeNull()
    m.arreter()
  })

  it('un ecran de jeu sans partie ni fin (partie finie entre-temps) ramene a la salle', async () => {
    const m = monter({ salle: salle(PARTIE_A) })
    await changer(() => {
      m.pret.value = false
    })
    await changer(() => {
      m.salle.value = salle()
      m.pret.value = true
    })
    // Nouvelle arrivee sur une adresse de jeu : la salle est libre
    expect(m.aller).toHaveBeenLastCalledWith('salle', 'replace')
    expect(m.ecran.value).toBe('salle')
    m.arreter()
  })
})
