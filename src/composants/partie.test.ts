import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ErreurApi } from '../api/erreurs'
import type { Jeu } from '../api/types'
import { trait as unTrait } from '../../tests/dessin'
import {
  EVA,
  etatDePartie,
  JOUEURS_DE_SALLE,
  LEA,
  TOM,
  vueDePartie,
} from '../../tests/vue-de-partie'
import type { EtatPartie } from '../fonctionnalites/temps-reel/suiviPartie'
import type { VueJeu } from '../fonctionnalites/temps-reel/protocolePartie'
import CompteARebours from './CompteARebours.vue'
import EcranJeu from './EcranJeu.vue'
import ZoneDessin from './ZoneDessin.vue'

// Les ecrans de « Dessine des mots », une phase et un role a la fois : ce que chacun voit, ce qu'il peut toucher, ce qu'il
// n'a PAS le droit de voir. Le composant ne decide rien : la vue du serveur dit la phase, le role et le temps.

const DESSINE: Jeu = {
  id: 'dessine-des-mots',
  nom: 'Dessine des mots',
  joueursMin: 2,
  joueursMax: 8,
}
const MOT = 'jet-ski'
/** Un morceau de dessin quelconque, reconnaissable a son identifiant. */
const trait = (id: number) => unTrait([[id % 300, 10]], { id })

beforeEach(() => {
  // jsdom n'a ni canevas 2D ni mise en page : un faux contexte suffit, la zone de dessin est testee a part (dessin.test.ts)
  const contexte = {
    createImageData: (largeur: number, hauteur: number) => ({
      width: largeur,
      height: hauteur,
      data: new Uint8ClampedArray(largeur * hauteur * 4),
    }),
    putImageData: vi.fn<() => void>(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => contexte) as never)
})
afterEach(() => vi.restoreAllMocks())

interface Options {
  vue?: Partial<VueJeu>
  partie?: Partial<EtatPartie> | null
  fin?: boolean
  hote?: boolean
  reconnexion?: boolean
  erreur?: unknown
}

function ecran(options: Options = {}): VueWrapper {
  const partie =
    options.partie === null
      ? null
      : etatDePartie({ vue: vueDePartie(options.vue), ...options.partie })
  return mount(EcranJeu, {
    attachTo: document.body,
    props: {
      nom: DESSINE.nom,
      jeu: DESSINE,
      fin: options.fin ?? false,
      hote: options.hote ?? true,
      joueurs: JOUEURS_DE_SALLE,
      partie,
      reconnexion: options.reconnexion ?? false,
      erreur: options.erreur ?? null,
      occupe: false,
    },
  })
}

const boutons = (composant: VueWrapper) => composant.findAll('button').map((b) => b.text())
const bouton = (composant: VueWrapper, nom: string) =>
  composant.findAll('button').find((b) => b.text() === nom)

describe('choix du mot', () => {
  const choix: Partial<VueJeu> = { phase: 'choix', indice: null, dessinCompte: 0 }

  it('le dessinateur voit trois mots a toucher, et le dit en titre', async () => {
    const composant = ecran({
      vue: {
        ...choix,
        role: 'dessinateur',
        dessinateur: LEA,
        propositions: [MOT, 'abricot', 'dauphin'],
      },
    })
    expect(composant.get('h1').text()).toBe('Choisis un mot à dessiner.')
    expect(boutons(composant)).toEqual(['Retour à la salle', MOT, 'abricot', 'dauphin'])
    await bouton(composant, 'abricot')!.trigger('click')
    expect(composant.emitted('choisir')).toEqual([['abricot']])
    composant.unmount()
  })

  it('un mot touche grise les autres : un seul envoi, meme avec un deuxieme toucher', async () => {
    const composant = ecran({
      vue: {
        ...choix,
        role: 'dessinateur',
        dessinateur: LEA,
        propositions: [MOT, 'abricot', 'dauphin'],
      },
    })
    await bouton(composant, MOT)!.trigger('click')
    expect(bouton(composant, 'abricot')!.attributes('disabled')).toBeDefined()
    expect(bouton(composant, MOT)!.attributes('aria-busy')).toBe('true')
    await bouton(composant, 'abricot')!.trigger('click')
    expect(composant.emitted('choisir')).toEqual([[MOT]])
    composant.unmount()
  })

  it('un choix refuse libere les boutons', async () => {
    const composant = ecran({
      vue: {
        ...choix,
        role: 'dessinateur',
        dessinateur: LEA,
        propositions: [MOT, 'abricot', 'dauphin'],
      },
    })
    await bouton(composant, MOT)!.trigger('click')
    await composant.setProps({
      partie: etatDePartie({
        vue: vueDePartie({
          ...choix,
          role: 'dessinateur',
          dessinateur: LEA,
          propositions: [MOT, 'abricot', 'dauphin'],
        }),
        refus: { n: 1, code: 'ACTION_ILLEGALE' },
      }),
    })
    expect(bouton(composant, 'abricot')!.attributes('disabled')).toBeUndefined()
    expect(composant.text()).not.toContain('Cette action')
    composant.unmount()
  })

  it('les autres attendent : « Tom choisit un mot… », aucun mot a toucher', () => {
    const composant = ecran({ vue: { ...choix, role: 'devineur', dessinateur: TOM } })
    expect(composant.get('h1').text()).toBe('Tom choisit un mot…')
    expect(boutons(composant)).toEqual(['Retour à la salle'])
    composant.unmount()
  })

  it('un spectateur attend aussi', () => {
    const composant = ecran({ vue: { ...choix, role: 'spectateur', dessinateur: TOM } })
    expect(composant.get('h1').text()).toBe('Tom choisit un mot…')
    composant.unmount()
  })
})

describe('dessin : le dessinateur', () => {
  const moi: Partial<VueJeu> = {
    role: 'dessinateur',
    dessinateur: LEA,
    mot: MOT,
    indice: '___-___',
  }

  it('voit son mot, la zone de dessin avec ses outils, et aucun champ de proposition', () => {
    const composant = ecran({ vue: moi })
    expect(composant.get('h1').text()).toBe(`Dessine : ${MOT}`)
    expect(composant.find('[aria-label="Outils de dessin"]').exists()).toBe(true)
    expect(composant.find('input').exists()).toBe(false)
    expect(composant.text()).toContain('Les autres voient ton dessin se faire.')
    composant.unmount()
  })

  it('remonte chaque morceau de dessin au parent', () => {
    const composant = ecran({ vue: moi })
    composant.getComponent(ZoneDessin).vm.$emit('action', trait(1))
    expect(composant.emitted('dessiner')).toEqual([[trait(1)]])
    composant.unmount()
  })

  it('une feuille pleine passe en lecture et le dit', () => {
    const composant = ecran({
      vue: { ...moi, dessinCompte: 400 },
      partie: { actions: Array.from({ length: 400 }, (_, i) => trait(i + 1)) },
    })
    expect(composant.text()).toContain('Ta feuille est pleine.')
    expect(composant.find('[aria-label="Outils de dessin"]').exists()).toBe(false)
    composant.unmount()
  })

  it('un refus du serveur se dit en une phrase', () => {
    const composant = ecran({ vue: moi, partie: { refus: { n: 1, code: 'ACTION_ILLEGALE' } } })
    expect(composant.get('[role="status"]:not(.sr-only)').text()).toBe(
      'Cette action n’est pas permise maintenant.',
    )
    composant.unmount()
  })
})

describe('dessin : un devineur', () => {
  it('voit un dessin en lecture, l’indice, ses propositions et un champ', () => {
    const composant = ecran({
      vue: { mesTentatives: [{ texte: 'bateau', trouve: false }] },
    })
    expect(composant.get('h1').text()).toBe('Trouve le mot.')
    expect(composant.getComponent(ZoneDessin).props('lecture')).toBe(true)
    expect(composant.find('[aria-label="Outils de dessin"]').exists()).toBe(false)
    expect(composant.get('.tracking-widest').text()).toBe('_ _ _ - _ _ _')
    expect(composant.text()).toContain('Le mot a 6 lettres.')
    const propositions = composant.get('[aria-label="Tes propositions"]')
    expect(propositions.text()).toBe('bateauPas ça')
    expect(composant.find('label[for="proposition"]').text()).toBe('Ta proposition')
    composant.unmount()
  })

  it('une proposition part nettoyee, vide le champ et garde le focus dedans', async () => {
    const composant = ecran()
    const champ = composant.get('input')
    await champ.setValue('  Jet Ski  ')
    await composant.get('form').trigger('submit')
    expect(composant.emitted('deviner')).toEqual([['Jet Ski']])
    expect((champ.element as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(champ.element)
    composant.unmount()
  })

  it('une proposition vide n’envoie rien', async () => {
    const composant = ecran()
    await composant.get('input').setValue('   ')
    await composant.get('form').trigger('submit')
    expect(composant.emitted('deviner')).toBeUndefined()
    composant.unmount()
  })

  it('le champ prend 60 caracteres au plus et ne corrige rien', () => {
    const composant = ecran()
    const champ = composant.get('input')
    expect(champ.attributes('maxlength')).toBe('60')
    expect(champ.attributes('autocomplete')).toBe('off')
    expect(champ.attributes('autocorrect')).toBe('off')
    expect(champ.attributes('spellcheck')).toBe('false')
    expect(champ.attributes('enterkeyhint')).toBe('send')
    composant.unmount()
  })

  it('ligne coupee : on ne propose pas dans le vide, et « On te reconnecte… » le dit', async () => {
    const composant = ecran({ reconnexion: true })
    expect(composant.text()).toContain('On te reconnecte…')
    await composant.get('input').setValue('chat')
    await composant.get('form').trigger('submit')
    expect(composant.emitted('deviner')).toBeUndefined()
    expect(composant.get('form button').attributes('disabled')).toBeDefined()
    composant.unmount()
  })

  it('un resultat que la vue ne porte pas encore est montre tout de suite, avec des mots', () => {
    const composant = ecran({
      partie: { tentativesEnAttente: [{ texte: 'bateau', trouve: false }] },
    })
    expect(composant.get('[aria-label="Tes propositions"]').text()).toBe('bateauPas ça')
    composant.unmount()
  })

  it('une fois le mot trouve, le champ disparait et le dit', () => {
    const composant = ecran({
      vue: { mesTentatives: [{ texte: 'jet ski', trouve: true }] },
    })
    expect(composant.find('input').exists()).toBe(false)
    expect(composant.text()).toContain('Tu as trouvé le mot. Attends les autres.')
    expect(composant.get('[aria-label="Tes propositions"]').text()).toBe('jet skiTrouvé')
    composant.unmount()
  })

  it('ne montre que les quatre dernieres propositions', () => {
    const composant = ecran({
      vue: {
        mesTentatives: ['a', 'b', 'c', 'd', 'e', 'f'].map((texte) => ({ texte, trouve: false })),
      },
    })
    expect(composant.findAll('[aria-label="Tes propositions"] li')).toHaveLength(4)
    composant.unmount()
  })

  it('le mot n’est nulle part dans l’ecran d’un devineur, meme si un serveur maladroit l’envoyait', () => {
    const composant = ecran({ vue: { mot: MOT } })
    expect(composant.html().toLowerCase()).not.toContain(MOT)
    composant.unmount()
  })

  it('un spectateur regarde : pas de champ, mais le dessin et l’indice', () => {
    const composant = ecran({ vue: { role: 'spectateur' } })
    expect(composant.get('h1').text()).toBe('Tu regardes la partie.')
    expect(composant.find('input').exists()).toBe(false)
    expect(composant.getComponent(ZoneDessin).props('lecture')).toBe(true)
    expect(composant.text()).toContain('Le mot a 6 lettres.')
    composant.unmount()
  })

  it('pendant que le dessinateur choisit, les autres sont prevenus qu’ils devineront bientot', () => {
    const composant = ecran({
      vue: { phase: 'choix', role: 'devineur', dessinateur: LEA, propositions: null, indice: null },
    })
    expect(composant.text()).toContain('Tu devines son dessin dans un instant.')
    expect(composant.findAll('button').map((b) => b.text())).toEqual(
      ['', 'Retour à la salle'].slice(1),
    )
    composant.unmount()
  })

  it('les pastilles disent qui dessine et qui a trouve, avec des mots', () => {
    const composant = ecran({
      vue: {
        joueurs: [
          { id: TOM, points: 0, aTrouve: false },
          { id: LEA, points: 0, aTrouve: false },
          { id: EVA, points: 0, aTrouve: true },
        ],
      },
    })
    const pastilles = composant
      .findAll('[aria-label="Joueurs de la partie"] li')
      .map((li) => li.text())
    expect(pastilles).toEqual(['Tomdessine', 'Léa(toi)', 'Eva a trouvé'])
    composant.unmount()
  })

  it('l’ecran ne bouge pas le focus quand la phase change (on tape peut-etre une proposition)', async () => {
    const composant = ecran()
    composant.get('input').element.focus()
    await composant.setProps({
      partie: etatDePartie({ vue: vueDePartie({ phase: 'revelation', mot: MOT, indice: null }) }),
    })
    await flushPromises()
    expect(document.activeElement).not.toBe(composant.get('h1').element)
    composant.unmount()
  })
})

describe('revelation', () => {
  const revelation: Partial<VueJeu> = {
    phase: 'revelation',
    mot: MOT,
    indice: null,
    points: { [TOM]: 42, [LEA]: 84, [EVA]: 0 },
    joueurs: [
      { id: TOM, points: 42, aTrouve: false },
      { id: LEA, points: 84, aTrouve: true },
      { id: EVA, points: 0, aTrouve: false },
    ],
  }

  it('dit le mot, ce que chacun a gagne et ses points, du plus haut au plus bas', () => {
    const composant = ecran({ vue: revelation })
    expect(composant.get('h1').text()).toBe(`C’était : ${MOT}`)
    const lignes = composant.findAll('[aria-label="Points de ce dessin"] li').map((li) => li.text())
    expect(lignes).toEqual(['Léatoi+8484 points', 'Tom+4242 points', 'Eva+00 points'])
    expect(composant.text()).toContain('Le prochain dessin arrive.')
    composant.unmount()
  })

  it('apres le dernier dessin : « Les résultats arrivent. »', () => {
    const composant = ecran({ vue: { ...revelation, manche: 3 } })
    expect(composant.text()).toContain('Les résultats arrivent.')
    composant.unmount()
  })
})

describe('fin de la partie', () => {
  const finale: Partial<VueJeu> = {
    phase: 'fin',
    dessinateur: null,
    echeanceMs: null,
    indice: null,
    classement: [
      { joueur: LEA, points: 118 },
      { joueur: TOM, points: 110 },
      { joueur: EVA, points: 110 },
    ],
  }

  it('le classement avec des rangs (egalite : meme rang), « toi », et le retour a la salle', async () => {
    const composant = ecran({ vue: finale })
    expect(composant.get('h1').text()).toBe('La partie est finie.')
    const lignes = composant.findAll('[aria-label="Classement"] li').map((li) => li.text())
    expect(lignes).toEqual(['11. Léatoi118 points', '22. Tom110 points', '22. Eva110 points'])
    // Pas de « Rejouer » tant que la salle n'est pas libre
    expect(boutons(composant)).toEqual(['Retour à la salle'])
    await bouton(composant, 'Retour à la salle')!.trigger('click')
    expect(composant.emitted('retour')).toHaveLength(1)
    composant.unmount()
  })

  it('salle libre : « Rejouer » pour l’hote, avec le classement gardé', () => {
    const composant = ecran({ vue: finale, fin: true })
    expect(boutons(composant)).toEqual(['Rejouer', 'Retour à la salle'])
    expect(composant.find('[aria-label="Classement"]').exists()).toBe(true)
    composant.unmount()
  })

  it('salle libre sans classement connu : seulement la phrase, « Rejouer » et le retour', () => {
    const composant = ecran({ vue: { phase: 'dessin' }, fin: true })
    expect(composant.get('h1').text()).toBe('La partie est finie.')
    expect(composant.find('[aria-label="Classement"]').exists()).toBe(false)
    expect(boutons(composant)).toEqual(['Rejouer', 'Retour à la salle'])
    composant.unmount()
  })

  it('les pseudos des joueurs partis restent dans le classement', async () => {
    const composant = ecran({ vue: finale })
    await composant.setProps({ joueurs: JOUEURS_DE_SALLE.filter((joueur) => joueur.id !== EVA) })
    expect(composant.get('[aria-label="Classement"]').text()).toContain('Eva')
    composant.unmount()
  })

  it('un joueur inconnu de la salle est « Un joueur », jamais son identifiant', () => {
    const composant = ecran({
      vue: { ...finale, classement: [{ joueur: 'ZZZZZZZZ', points: 5 }] },
    })
    expect(composant.get('[aria-label="Classement"]').text()).toContain('Un joueur')
    expect(composant.html()).not.toContain('ZZZZZZZZ')
    composant.unmount()
  })
})

describe('autour de la partie', () => {
  it('avant la premiere vue : « On rejoint la partie… »', () => {
    const composant = ecran({ partie: { vue: null, statut: 'attente' } })
    expect(composant.get('h1').text()).toBe('On rejoint la partie…')
    expect(composant.find('input').exists()).toBe(false)
    composant.unmount()
  })

  it('une partie que le serveur ne connait plus : trois phrases et le retour a la salle', async () => {
    const composant = ecran({ partie: { vue: null, statut: 'perdue' } })
    expect(composant.text()).toContain('Cette partie n’existe plus.')
    await bouton(composant, 'Retour à la salle')!.trigger('click')
    expect(composant.emitted('retour')).toHaveLength(1)
    composant.unmount()
  })

  it('« Dessin 2 sur 3 » et le retour a la salle sont toujours la, sans prendre de place', () => {
    const composant = ecran({ vue: { manche: 2 } })
    expect(composant.get('header').text()).toContain('Dessin 2 sur 3')
    expect(composant.get('header button').text()).toBe('Retour à la salle')
    composant.unmount()
  })

  it('annonce « Tom a trouvé. » sans jamais dire le mot, et « Pas ça. » pour soi', () => {
    const composant = ecran({
      partie: {
        annonces: [
          { n: 1, nom: 'tentative.resultat', trouve: false },
          { n: 2, nom: 'joueur.a_trouve', joueur: TOM },
        ],
      },
    })
    const annonces = composant.get('.sr-only[aria-live="polite"]')
    expect(annonces.text()).toBe('Pas ça.Tom a trouvé.')
    composant.unmount()
  })

  it('ne dit pas deux fois qu’on a trouve : « Bravo » suffit', () => {
    const composant = ecran({
      partie: {
        annonces: [
          { n: 1, nom: 'tentative.resultat', trouve: true },
          { n: 2, nom: 'joueur.a_trouve', joueur: LEA },
        ],
      },
    })
    expect(composant.get('.sr-only[aria-live="polite"]').text()).toBe('Bravo, tu as trouvé.')
    composant.unmount()
  })

  it('un refus inconnu du contrat reste une phrase calme', () => {
    const composant = ecran({
      partie: { refus: { n: 1, code: 'VERSION_NON_SUPPORTEE' } },
    })
    expect(composant.get('p[role="status"]').text()).not.toBe('')
    expect(new ErreurApi('INCONNU', 0).code).toBe('INCONNU')
    composant.unmount()
  })
})

describe('cas limites de l’ecran', () => {
  it('deux touchers d’un meme instant n’envoient qu’un seul mot', async () => {
    const composant = ecran({
      vue: {
        phase: 'choix',
        role: 'dessinateur',
        dessinateur: LEA,
        propositions: [MOT, 'abricot', 'dauphin'],
        indice: null,
      },
    })
    const bouton = composant.findAll('button').find((b) => b.text() === MOT)!
      .element as HTMLButtonElement
    bouton.click()
    bouton.click()
    await flushPromises()
    expect(composant.emitted('choisir')).toEqual([[MOT]])
    composant.unmount()
  })

  it('sans « moi » dans la salle, rien ne casse : pas de « toi »', () => {
    const composant = mount(EcranJeu, {
      attachTo: document.body,
      props: {
        nom: DESSINE.nom,
        jeu: DESSINE,
        fin: false,
        hote: false,
        joueurs: JOUEURS_DE_SALLE.map((joueur) => ({ ...joueur, estMoi: false })),
        partie: etatDePartie(),
        reconnexion: false,
        erreur: null,
        occupe: false,
      },
    })
    expect(composant.text()).not.toContain('(toi)')
    composant.unmount()
  })

  it('un mot que le serveur ne donne pas ne fait pas planter les titres', () => {
    const dessinateur = ecran({ vue: { role: 'dessinateur', dessinateur: LEA, mot: null } })
    expect(dessinateur.get('h1').text()).toBe('Dessine :')
    dessinateur.unmount()
    const revelation = ecran({ vue: { phase: 'revelation', mot: null, indice: null } })
    expect(revelation.get('h1').text()).toBe('C’était :')
    revelation.unmount()
  })
})

describe('CompteARebours', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(10_000)
  })
  afterEach(() => vi.useRealTimers())

  it('decompte les secondes d’apres l’echeance, arrondies au-dessus, et s’arrete a 0', () => {
    const composant = mount(CompteARebours, { props: { fin: 10_000 + 3_200 } })
    expect(composant.get('[role="timer"]').text().replace(/\s+/g, ' ')).toBe('Temps restant : 4 s')
    vi.advanceTimersByTime(1000)
    return composant.vm.$nextTick().then(() => {
      expect(composant.get('[role="timer"]').text()).toContain('3 s')
      vi.advanceTimersByTime(10_000)
      return composant.vm.$nextTick().then(() => {
        expect(composant.get('[role="timer"]').text()).toContain('0 s')
        composant.unmount()
      })
    })
  })

  it('les cinq dernieres secondes changent de cadre, pas seulement de couleur', async () => {
    const composant = mount(CompteARebours, { props: { fin: 10_000 + 9_000 } })
    expect(composant.get('[role="timer"]').classes()).not.toContain('border-2')
    vi.advanceTimersByTime(4_000)
    await composant.vm.$nextTick()
    expect(composant.get('[role="timer"]').classes()).toContain('border-2')
    composant.unmount()
  })

  it('sans echeance : rien', () => {
    const composant = mount(CompteARebours, { props: { fin: null } })
    expect(composant.find('[role="timer"]').exists()).toBe(false)
    composant.unmount()
  })

  it('une echeance deja passee affiche 0, jamais un temps negatif', () => {
    const composant = mount(CompteARebours, { props: { fin: 1_000 } })
    expect(composant.get('[role="timer"]').text()).toContain('0 s')
    composant.unmount()
  })
})
