import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import { ErreurApi } from '../api/erreurs'
import type { Jeu, Salle } from '../api/types'
import EcranJeu from './EcranJeu.vue'
import LancementPartie from './LancementPartie.vue'
import UiBouton from './UiBouton.vue'

const DESSINE: Jeu = {
  id: 'dessine-des-mots',
  nom: 'Dessine des mots',
  joueursMin: 2,
  joueursMax: 8,
}
const PARTIE = { jeu: 'dessine-des-mots', id: '0193f8a0-0000-7000-8000-000000000001' }

function salle(options: { moiHote: boolean; joueurs: number; partie?: boolean }): Salle {
  return {
    code: 'K7M2QX',
    capacite: 8,
    expireLe: '2026-12-21T20:00:00+00:00',
    seq: 1,
    joueurs: Array.from({ length: options.joueurs }, (_, index) => ({
      id: `MEMB000${index}`,
      pseudo: `Joueur ${index}`,
      estHote: index === 0,
      estMoi: options.moiHote ? index === 0 : index === 1,
    })),
    partie: options.partie ? PARTIE : null,
  }
}

function lancement(
  options: Parameters<typeof salle>[0],
  autres: {
    jeux?: readonly Jeu[] | undefined
    erreurJeux?: unknown
    erreur?: unknown
    occupe?: boolean
  } = {},
) {
  return mount(LancementPartie, {
    props: {
      salle: salle(options),
      jeux: 'jeux' in autres ? autres.jeux : [DESSINE],
      erreurJeux: autres.erreurJeux ?? null,
      erreur: autres.erreur ?? null,
      occupe: autres.occupe ?? false,
    },
  })
}

const bouton = (composant: ReturnType<typeof lancement>, texte: string) =>
  composant.findAll('button').find((b) => b.text() === texte)

describe('UiBouton desactive', () => {
  it('ne declenche aucun clic, sans l’air d’attendre une reponse', async () => {
    const composant = mount(UiBouton, { props: { desactive: true }, slots: { default: 'Lancer' } })
    await composant.get('button').trigger('click')
    expect(composant.get('button').attributes('disabled')).toBeDefined()
    expect(composant.get('button').attributes('aria-busy')).toBeUndefined()
    expect(composant.get('button').classes()).toContain('cursor-not-allowed')
    expect(composant.emitted('click')).toBeUndefined()
  })
})

describe('LancementPartie', () => {
  it('liste les jeux du catalogue avec leurs nombres de joueurs', () => {
    const composant = lancement({ moiHote: false, joueurs: 2 })
    expect(composant.get('h2').text()).toBe('Jeux')
    expect(composant.get('li').text()).toContain('Dessine des mots')
    expect(composant.get('li').text()).toContain('De 2 à 8 joueurs')
  })

  it('l’hote lance le jeu : « Lancer Dessine des mots » envoie l’identifiant du jeu', async () => {
    const composant = lancement({ moiHote: true, joueurs: 2 })
    const lancer = bouton(composant, 'Lancer Dessine des mots')!
    expect(lancer.attributes('disabled')).toBeUndefined()
    expect(lancer.classes()).toContain('bg-primaire')
    await lancer.trigger('click')
    expect(composant.emitted('lancer')).toEqual([['dessine-des-mots']])
  })

  it('l’hote seul ne peut pas lancer : bouton grise, raison dite, relie au bouton', async () => {
    const composant = lancement({ moiHote: true, joueurs: 1 })
    const lancer = bouton(composant, 'Lancer Dessine des mots')!
    expect(lancer.attributes('disabled')).toBeDefined()
    expect(lancer.classes()).not.toContain('bg-primaire')
    expect(composant.get('#explication-dessine-des-mots').text()).toBe(
      'Il faut au moins 2 joueurs.',
    )
    expect(lancer.attributes('aria-describedby')).toBe('explication-dessine-des-mots')
    await lancer.trigger('click')
    expect(composant.emitted('lancer')).toBeUndefined()
  })

  it('trop de joueurs pour le jeu : la raison est dite aussi', () => {
    const composant = lancement(
      { moiHote: true, joueurs: 3 },
      { jeux: [{ ...DESSINE, joueursMax: 2 }] },
    )
    expect(composant.text()).toContain('Il y a trop de joueurs. Il en faut 2 au plus.')
    expect(bouton(composant, 'Lancer Dessine des mots')!.attributes('disabled')).toBeDefined()
  })

  it('un joueur qui n’est pas l’hote attend l’hote, sans bouton de lancement', () => {
    const composant = lancement({ moiHote: false, joueurs: 3 })
    expect(composant.text()).toContain('L’hôte va lancer la partie.')
    expect(composant.findAll('button')).toHaveLength(0)
  })

  it('pendant un lancement, le bouton attend la reponse', () => {
    const composant = lancement({ moiHote: true, joueurs: 2 }, { occupe: true })
    // Rien n'a encore ete touche : seul le bouton du dernier jeu lance attend
    expect(bouton(composant, 'Lancer Dessine des mots')!.attributes('aria-busy')).toBeUndefined()
  })

  it('une partie en cours : « Retour dans la partie », sans bouton de lancement', async () => {
    const composant = lancement({ moiHote: true, joueurs: 2, partie: true })
    expect(composant.text()).toContain('Une partie de Dessine des mots est en cours.')
    expect(bouton(composant, 'Lancer Dessine des mots')).toBeUndefined()
    await bouton(composant, 'Retour dans la partie')!.trigger('click')
    expect(composant.emitted('entrer')).toHaveLength(1)
  })

  it('une partie en cours dont le catalogue n’est pas la se nomme par son identifiant', () => {
    const composant = lancement({ moiHote: false, joueurs: 2, partie: true }, { jeux: undefined })
    expect(composant.text()).toContain('Une partie de dessine-des-mots est en cours.')
  })

  it('l’hote attend le catalogue ; si le catalogue manque, il le redemande', async () => {
    const attente = lancement({ moiHote: true, joueurs: 2 }, { jeux: undefined })
    expect(attente.text()).toContain('Les jeux arrivent.')
    const panne = lancement(
      { moiHote: true, joueurs: 2 },
      { jeux: undefined, erreurJeux: new ErreurApi('RESEAU', null) },
    )
    expect(panne.text()).not.toContain('Les jeux arrivent.')
    expect(panne.text()).toContain('On n’arrive pas à joindre le site.')
    await bouton(panne, 'Réessayer')!.trigger('click')
    expect(panne.emitted('rechargerJeux')).toHaveLength(1)
  })

  it('un joueur sans pouvoir de lancer n’est pas embete par une panne du catalogue', () => {
    const composant = lancement(
      { moiHote: false, joueurs: 2 },
      { jeux: undefined, erreurJeux: new ErreurApi('RESEAU', null) },
    )
    expect(composant.text()).toBe('JeuxL’hôte va lancer la partie.')
  })

  it('un lancement refuse montre ses trois phrases, et « Réessayer » relance le meme jeu', async () => {
    const composant = lancement(
      { moiHote: true, joueurs: 2 },
      { erreur: new ErreurApi('NOMBRE_DE_JOUEURS_INVALIDE', 422) },
    )
    await bouton(composant, 'Lancer Dessine des mots')!.trigger('click')
    expect(composant.text()).toContain('Il n’y a pas le bon nombre de joueurs.')
    await bouton(composant, 'Réessayer')!.trigger('click')
    expect(composant.emitted('lancer')).toEqual([['dessine-des-mots'], ['dessine-des-mots']])
  })
})

function ecranJeu(options: {
  fin: boolean
  hote: boolean
  joueurs: number
  jeu?: Jeu | undefined
  erreur?: unknown
}) {
  return mount(EcranJeu, {
    attachTo: document.body,
    props: {
      nom: 'Dessine des mots',
      jeu: 'jeu' in options ? options.jeu : DESSINE,
      fin: options.fin,
      hote: options.hote,
      joueurs: salle({ moiHote: options.hote, joueurs: options.joueurs }).joueurs,
      partie: null,
      reconnexion: false,
      erreur: options.erreur ?? null,
      occupe: false,
    },
  })
}

describe('EcranJeu : la partie et sa fin', () => {
  it('avant la vue de la partie : « On rejoint la partie… » et le retour a la salle', async () => {
    const composant = ecranJeu({ fin: false, hote: false, joueurs: 3 })
    expect(composant.get('h1').text()).toBe('On rejoint la partie…')
    await composant.get('button').trigger('click')
    expect(composant.emitted('retour')).toHaveLength(1)
    composant.unmount()
  })
  it('le titre prend le focus a l’arrivee et a la fin de la partie', async () => {
    const composant = ecranJeu({ fin: false, hote: true, joueurs: 3 })
    expect(document.activeElement).toBe(composant.get('h1').element)
    ;(document.activeElement as HTMLElement).blur()
    await composant.setProps({ fin: true })
    await flushPromises()
    expect(document.activeElement).toBe(composant.get('h1').element)
    expect(composant.get('h1').text()).toBe('La partie est finie.')
    composant.unmount()
  })

  it('fin de partie pour l’hote : « Rejouer » principal, « Retour a la salle » secondaire', async () => {
    const composant = ecranJeu({ fin: true, hote: true, joueurs: 2 })
    const boutons = composant.findAll('button')
    expect(boutons.map((b) => b.text())).toEqual(['Rejouer', 'Retour à la salle'])
    expect(boutons[0]!.classes()).toContain('bg-primaire')
    expect(boutons[1]!.classes()).not.toContain('bg-primaire')
    await boutons[0]!.trigger('click')
    expect(composant.emitted('rejouer')).toHaveLength(1)
    composant.unmount()
  })

  it('fin de partie pour un autre joueur : on attend l’hote, un seul bouton', () => {
    const composant = ecranJeu({ fin: true, hote: false, joueurs: 3 })
    expect(composant.text()).toContain('L’hôte peut relancer une partie.')
    expect(composant.findAll('button').map((b) => b.text())).toEqual(['Retour à la salle'])
    composant.unmount()
  })

  it('fin de partie sans assez de joueurs : « Rejouer » grise, la raison est dite, le retour devient principal', () => {
    const composant = ecranJeu({ fin: true, hote: true, joueurs: 1 })
    const boutons = composant.findAll('button')
    expect(boutons[0]!.attributes('disabled')).toBeDefined()
    expect(boutons[0]!.attributes('aria-describedby')).toBe('explication-rejouer')
    expect(composant.get('#explication-rejouer').text()).toBe('Il faut au moins 2 joueurs.')
    expect(boutons[1]!.classes()).toContain('bg-primaire')
    composant.unmount()
  })

  it('fin de partie sans catalogue : « Rejouer » reste possible, le back juge', () => {
    const composant = ecranJeu({ fin: true, hote: true, joueurs: 1, jeu: undefined })
    expect(composant.findAll('button')[0]!.attributes('disabled')).toBeUndefined()
    composant.unmount()
  })

  it('un « Rejouer » refuse dit pourquoi et « Réessayer » le relance', async () => {
    const composant = ecranJeu({
      fin: true,
      hote: true,
      joueurs: 2,
      erreur: new ErreurApi('PAS_HOTE', 403),
    })
    expect(composant.text()).toContain('Seul l’hôte peut faire ça.')
    await composant
      .findAll('button')
      .find((b) => b.text() === 'Réessayer')!
      .trigger('click')
    expect(composant.emitted('rejouer')).toHaveLength(1)
    composant.unmount()
  })
})
