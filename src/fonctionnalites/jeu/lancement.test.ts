// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { Jeu, Salle } from '../../api/types'
import { actionPrincipale, jeuLancable, nomDuJeu, regleDeLancement, suisHote } from './lancement'
import { explicationDeLancement } from './texte'

const DESSINE: Jeu = {
  id: 'dessine-des-mots',
  nom: 'Dessine des mots',
  joueursMin: 2,
  joueursMax: 8,
}
const UN_A_QUATRE: Jeu = { id: 'petit', nom: 'Petit jeu', joueursMin: 1, joueursMax: 4 }

function salle(joueurs: { estHote?: boolean; estMoi?: boolean }[], partie = false): Salle {
  return {
    code: 'K7M2QX',
    capacite: 8,
    expireLe: '2026-12-21T20:00:00+00:00',
    seq: 1,
    joueurs: joueurs.map((joueur, index) => ({
      id: `MEMB${index}`,
      pseudo: `Joueur ${index}`,
      estHote: joueur.estHote ?? false,
      estMoi: joueur.estMoi ?? false,
    })),
    partie: partie ? { jeu: DESSINE.id, id: '0193f8a0-0000-7000-8000-000000000001' } : null,
  }
}

describe('regleDeLancement', () => {
  it.each([
    [1, 'trop-peu'],
    [2, 'ok'],
    [8, 'ok'],
    [9, 'trop'],
  ] as const)('%s joueurs pour « Dessine des mots » : %s', (nombre, attendu) => {
    expect(regleDeLancement(DESSINE, nombre)).toBe(attendu)
  })

  it('lit les bornes du catalogue, jamais un nombre ecrit en dur', () => {
    expect(regleDeLancement(UN_A_QUATRE, 1)).toBe('ok')
    expect(regleDeLancement(UN_A_QUATRE, 5)).toBe('trop')
  })
})

describe('explicationDeLancement', () => {
  it('dit combien de joueurs il faut, avec les nombres du catalogue', () => {
    expect(explicationDeLancement(DESSINE, 'trop-peu')).toBe('Il faut au moins 2 joueurs.')
    expect(explicationDeLancement(DESSINE, 'trop')).toBe(
      'Il y a trop de joueurs. Il en faut 8 au plus.',
    )
    expect(explicationDeLancement(DESSINE, 'ok')).toBeNull()
  })
})

describe('suisHote', () => {
  it('est vrai seulement pour le joueur de l’ecran quand il est l’hote', () => {
    expect(suisHote(salle([{ estHote: true, estMoi: true }, {}]))).toBe(true)
    expect(suisHote(salle([{ estHote: true }, { estMoi: true }]))).toBe(false)
    expect(suisHote(salle([]))).toBe(false)
  })
})

describe('nomDuJeu et jeuLancable', () => {
  it('donne le nom du catalogue, ou l’identifiant quand le catalogue ne le connait pas', () => {
    expect(nomDuJeu([DESSINE], 'dessine-des-mots')).toBe('Dessine des mots')
    expect(nomDuJeu([DESSINE], 'inconnu')).toBe('inconnu')
    expect(nomDuJeu(undefined, 'dessine-des-mots')).toBe('dessine-des-mots')
  })

  it('choisit le premier jeu qui va avec le nombre de joueurs', () => {
    expect(jeuLancable([DESSINE, UN_A_QUATRE], 1)?.id).toBe('petit')
    expect(jeuLancable([DESSINE, UN_A_QUATRE], 3)?.id).toBe('dessine-des-mots')
    expect(jeuLancable([DESSINE], 1)).toBeNull()
    expect(jeuLancable(undefined, 3)).toBeNull()
  })
})

describe('actionPrincipale : un seul bouton principal dans la salle', () => {
  const moiHote = [{ estHote: true, estMoi: true }, {}]

  it('« Retour dans la partie » quand une partie est en cours, hote ou non', () => {
    expect(actionPrincipale(salle(moiHote, true), [DESSINE])).toBe('entrer')
    expect(actionPrincipale(salle([{ estHote: true }, { estMoi: true }], true), [DESSINE])).toBe(
      'entrer',
    )
  })

  it('« Lancer » pour l’hote quand il y a assez de joueurs', () => {
    expect(actionPrincipale(salle(moiHote), [DESSINE])).toBe('lancer')
  })

  it('« Inviter » sinon : seul, pas hote, ou catalogue pas encore la', () => {
    expect(actionPrincipale(salle([{ estHote: true, estMoi: true }]), [DESSINE])).toBe('inviter')
    expect(actionPrincipale(salle([{ estHote: true }, { estMoi: true }]), [DESSINE])).toBe(
      'inviter',
    )
    expect(actionPrincipale(salle(moiHote), undefined)).toBe('inviter')
  })
})
