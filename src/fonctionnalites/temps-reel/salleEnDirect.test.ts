import { describe, expect, it } from 'vitest'

import type { Salle } from '../../api/types'
import { appliquerEvenement } from './salleEnDirect'

const salle: Salle = {
  code: 'K7M2QX',
  capacite: 8,
  expireLe: '2026-12-20T20:00:00+00:00',
  seq: 3,
  joueurs: [
    { id: 'R4TQ8M2K', pseudo: 'Léa', estHote: true, estMoi: true },
    { id: 'W7ZN3C5B', pseudo: 'Tom', estHote: false, estMoi: false },
  ],
  partie: null,
}

describe('appliquerEvenement', () => {
  it('une arrivee ajoute le membre (jamais « moi ») et avance le seq', () => {
    const { salle: apres, moiParti } = appliquerEvenement(salle, 4, {
      nom: 'membre.arrive',
      membre: { id: 'ZP9D4E6F', pseudo: 'Max', estHote: false },
    })
    expect(apres.seq).toBe(4)
    expect(apres.joueurs.at(-1)).toEqual({
      id: 'ZP9D4E6F',
      pseudo: 'Max',
      estHote: false,
      estMoi: false,
    })
    expect(moiParti).toBe(false)
    // L'etat de depart n'est pas touche
    expect(salle.joueurs).toHaveLength(2)
  })

  it('une arrivee deja connue ne change pas la liste (idempotent)', () => {
    const { salle: apres } = appliquerEvenement(salle, 4, {
      nom: 'membre.arrive',
      membre: { id: 'W7ZN3C5B', pseudo: 'Tom autre', estHote: true },
    })
    expect(apres.joueurs).toEqual(salle.joueurs)
  })

  it('un depart retire le membre ; le nouvel hote est celui que le serveur nomme', () => {
    const { salle: apres, moiParti } = appliquerEvenement(salle, 4, {
      nom: 'membre.parti',
      membreId: 'R4TQ8M2K',
      nouvelHoteId: 'W7ZN3C5B',
    })
    expect(apres.joueurs).toEqual([{ id: 'W7ZN3C5B', pseudo: 'Tom', estHote: true, estMoi: false }])
    expect(moiParti).toBe(true)
  })

  it('un depart sans nouvel hote ne change l’hote de personne', () => {
    const { salle: apres, moiParti } = appliquerEvenement(salle, 4, {
      nom: 'membre.parti',
      membreId: 'W7ZN3C5B',
      nouvelHoteId: null,
    })
    expect(apres.joueurs).toEqual([salle.joueurs[0]])
    expect(moiParti).toBe(false)
  })

  it('un depart d’un inconnu est sans effet (rejeu)', () => {
    const { salle: apres } = appliquerEvenement(salle, 4, {
      nom: 'membre.parti',
      membreId: 'ZP9D4E6F',
      nouvelHoteId: null,
    })
    expect(apres.joueurs).toEqual(salle.joueurs)
  })

  it('un renommage change le pseudo du membre, y compris le sien', () => {
    const { salle: apres } = appliquerEvenement(salle, 4, {
      nom: 'membre.renomme',
      membreId: 'R4TQ8M2K',
      pseudo: 'Léa B.',
    })
    expect(apres.joueurs.map((j) => j.pseudo)).toEqual(['Léa B.', 'Tom'])
    expect(apres.joueurs[0]?.estMoi).toBe(true)
  })

  it('une partie terminee libere la salle ; la fin d’une autre partie ne touche pas la partie courante', () => {
    const enCours = {
      ...salle,
      partie: { jeu: 'dessine-des-mots', id: '018f0000-0000-7000-8000-000000000009' },
    }
    const fin = (partieId: string) =>
      appliquerEvenement(enCours, 5, { nom: 'partie.terminee', partieId }).salle
    expect(fin('018f0000-0000-7000-8000-000000000009').partie).toBeNull()
    expect(fin('018f0000-0000-7000-8000-000000000001').partie).toEqual(enCours.partie)
    expect(fin('018f0000-0000-7000-8000-000000000009').seq).toBe(5)
  })

  it('une partie lancee la pose sur la salle', () => {
    const { salle: apres } = appliquerEvenement(salle, 4, {
      nom: 'partie.lancee',
      jeu: 'dessine-des-mots',
      partieId: '018f0000-0000-7000-8000-000000000009',
    })
    expect(apres.partie).toEqual({
      jeu: 'dessine-des-mots',
      id: '018f0000-0000-7000-8000-000000000009',
    })
  })
})
