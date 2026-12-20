import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { nextTick, ref } from 'vue'

import { PALETTES, teinteSur, type Action } from '../fonctionnalites/dessin'
import { forme, remplir, trait } from '../../tests/dessin'
import BarreOutilsDessin from './BarreOutilsDessin.vue'
import IconeDessin, { type NomIconeDessin } from './IconeDessin.vue'
import { useThemeCourant } from './themeCourant'
import ZoneDessin from './ZoneDessin.vue'

// jsdom n'a ni canevas 2D ni mise en page : on lui donne un faux contexte (qui garde le dernier ImageData pose) et un
// rectangle d'affichage de 640 x 480 (la grille de 320 x 240 vue au double).
const ECHELLE = 2
let putImageData: Mock<(image: ImageData, x: number, y: number) => void>
let setPointerCapture: Mock<(id: number) => void>
let releasePointerCapture: Mock<(id: number) => void>

beforeEach(() => {
  putImageData = vi.fn<(image: ImageData, x: number, y: number) => void>()
  setPointerCapture = vi.fn<(id: number) => void>()
  releasePointerCapture = vi.fn<(id: number) => void>()
  const contexte = {
    createImageData: (largeur: number, hauteur: number) => ({
      width: largeur,
      height: hauteur,
      data: new Uint8ClampedArray(largeur * hauteur * 4),
    }),
    putImageData,
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => contexte) as never)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 320 * ECHELLE,
    height: 240 * ECHELLE,
  } as DOMRect)
  Object.assign(HTMLElement.prototype, { setPointerCapture, releasePointerCapture })
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture')
  Reflect.deleteProperty(HTMLElement.prototype, 'releasePointerCapture')
})

/** La couleur du pixel (x, y) de ce que le canevas a recu en dernier. */
function couleur(x: number, y: number): string {
  const image = putImageData.mock.lastCall?.[0] as ImageData
  const o = (y * 320 + x) * 4
  const hex = (v: number) => v.toString(16).padStart(2, '0')
  return `#${hex(image.data[o]!)}${hex(image.data[o + 1]!)}${hex(image.data[o + 2]!)}`.toUpperCase()
}

type Zone = VueWrapper<InstanceType<typeof ZoneDessin>>

/** Un evenement pointeur a la case (x, y) de la grille. */
function pointeur(
  zone: Zone,
  type: string,
  [x, y]: [number, number],
  options: { id?: number; genre?: string; bouton?: number; regroupes?: [number, number][] } = {},
): void {
  const Evenement = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
  const evenement = new Evenement(type, {
    bubbles: true,
    cancelable: true,
    clientX: (x + 0.5) * ECHELLE,
    clientY: (y + 0.5) * ECHELLE,
    button: options.bouton ?? 0,
  })
  Object.defineProperty(evenement, 'pointerId', { value: options.id ?? 1 })
  Object.defineProperty(evenement, 'pointerType', { value: options.genre ?? 'touch' })
  if (options.regroupes !== undefined) {
    const regroupes = options.regroupes.map(
      ([cx, cy]) =>
        ({ clientX: (cx + 0.5) * ECHELLE, clientY: (cy + 0.5) * ECHELLE }) as PointerEvent,
    )
    Object.defineProperty(evenement, 'getCoalescedEvents', { value: () => regroupes })
  }
  zone.get('canvas').element.dispatchEvent(evenement)
}

const actionsEmises = (zone: Zone): Action[] =>
  (zone.emitted('action') ?? []).map((e) => e[0] as Action)

function monter(actions: readonly unknown[] = [], lecture = false): Zone {
  return mount(ZoneDessin, { props: { actions, lecture }, attachTo: document.body })
}

/** Un parent qui fait comme la manche : chaque action emise est ajoutee tout de suite a la liste. */
function monterAvecEcho(): { zone: Zone; actions: Action[] } {
  const actions: Action[] = []
  const zone: Zone = mount(ZoneDessin, {
    props: {
      actions: [],
      onAction: (action: Action) => {
        actions.push(action)
        void zone.setProps({ actions: [...actions] })
      },
    },
    attachTo: document.body,
  })
  return { zone, actions }
}

describe('ZoneDessin : le dessin', () => {
  it('peint les actions recues, case pour case, avec les couleurs du theme', async () => {
    // Given un dessin deja commence : un trait noir et un carre plein rouge
    const zone = monter([
      trait([
        [10, 10],
        [60, 10],
      ]),
      forme('carre', [100, 100], [140, 140], { couleur: 4, plein: true }),
    ])
    await nextTick()

    // Then le canevas montre le fond, le trait et le carre
    expect(couleur(5, 5)).toBe(PALETTES.clair[0])
    expect(couleur(30, 10)).toBe(PALETTES.clair[1])
    expect(couleur(120, 120)).toBe(PALETTES.clair[4])
    expect(zone.get('canvas').attributes('width')).toBe('320')
    expect(zone.get('canvas').attributes('height')).toBe('240')
  })

  it('rejoue seulement les actions nouvelles quand la liste grandit', async () => {
    const zone = monter([])
    await nextTick()
    expect(couleur(30, 10)).toBe(PALETTES.clair[0])

    await zone.setProps({
      actions: [
        trait([
          [10, 10],
          [60, 10],
        ]),
      ],
    })
    expect(couleur(30, 10)).toBe(PALETTES.clair[1])

    await zone.setProps({
      actions: [
        trait([
          [10, 10],
          [60, 10],
        ]),
        remplir(200, 200, 4),
      ],
    })
    expect(couleur(200, 200)).toBe(PALETTES.clair[4])
    expect(couleur(30, 10)).toBe(PALETTES.clair[1])
  })

  it('repart d’une feuille vierge quand la liste diminue, et ignore les actions illegales', async () => {
    const zone = monter([remplir(5, 5, 4), { op: 'danse' }])
    await nextTick()
    expect(couleur(100, 100)).toBe(PALETTES.clair[4])

    await zone.setProps({ actions: [trait([[20, 20]])] })
    expect(couleur(100, 100)).toBe(PALETTES.clair[0])
    expect(couleur(20, 20)).toBe(PALETTES.clair[1])
  })

  it('suit le theme : celui d’un parent qui le force, puis celui qu’on lui donne en direct', async () => {
    const parent = document.createElement('div')
    parent.setAttribute('data-theme', 'sombre')
    document.body.append(parent)
    const zone = mount(ZoneDessin, {
      props: { actions: [remplir(5, 5, 4)] },
      attachTo: parent,
    })
    await nextTick()
    expect(couleur(100, 100)).toBe(PALETTES.sombre[4])

    parent.setAttribute('data-theme', 'clair')
    await vi.waitFor(() => expect(couleur(100, 100)).toBe(PALETTES.clair[4]))
    zone.unmount()
    parent.remove()
  })

  it('se passe d’un canevas sans contexte 2D : rien ne plante, rien ne se peint', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const zone = monter([remplir(5, 5, 4)])
    await nextTick()
    pointeur(zone, 'pointerdown', [10, 10])
    expect(actionsEmises(zone)).toEqual([])
    pointeur(zone, 'pointerup', [10, 10])
    expect(putImageData).not.toHaveBeenCalled()
  })
})

describe('ZoneDessin : le crayon', () => {
  it('envoie les points par morceaux a 10 par seconde au plus, puis ferme le trait au bout du doigt', async () => {
    const zone = monter()
    await nextTick()

    // Given un doigt qui se pose et qui glisse
    pointeur(zone, 'pointerdown', [10, 10])
    expect(setPointerCapture).toHaveBeenCalledWith(1)
    pointeur(zone, 'pointermove', [20, 10])
    pointeur(zone, 'pointermove', [30, 10])
    // Then rien n'est parti avant le premier battement, et le trait se voit deja (apercu)
    expect(actionsEmises(zone)).toEqual([])
    expect(couleur(25, 10)).toBe(PALETTES.clair[1])

    // When 100 ms passent : un seul morceau, ouvert
    vi.advanceTimersByTime(99)
    expect(actionsEmises(zone)).toEqual([])
    vi.advanceTimersByTime(1)
    expect(actionsEmises(zone)).toHaveLength(1)
    expect(actionsEmises(zone)[0]).toMatchObject({
      op: 'trait',
      id: 1,
      couleur: 1,
      epaisseur: 1,
      fin: false,
      points: [
        [10, 10],
        [20, 10],
        [30, 10],
      ],
    })

    // Et sans rien de neuf, le battement suivant n'envoie rien
    vi.advanceTimersByTime(300)
    expect(actionsEmises(zone)).toHaveLength(1)

    // When le doigt se leve : le dernier morceau ferme le trait
    pointeur(zone, 'pointermove', [40, 12])
    pointeur(zone, 'pointerup', [41, 12])
    expect(releasePointerCapture).toHaveBeenCalledWith(1)
    expect(actionsEmises(zone)).toHaveLength(2)
    expect(actionsEmises(zone)[1]).toMatchObject({
      id: 1,
      fin: true,
      points: [
        [40, 12],
        [41, 12],
      ],
    })

    // Et le battement est arrete
    vi.advanceTimersByTime(1000)
    expect(actionsEmises(zone)).toHaveLength(2)
  })

  it('un toucher d’un point est un trait d’un point ; chaque trait a son identifiant, apres ceux d’avant', async () => {
    const zone = monter([trait([[1, 1]], { id: 1 }), trait([[2, 2]], { id: 2 })])
    await nextTick()

    pointeur(zone, 'pointerdown', [50, 50])
    pointeur(zone, 'pointerup', [50, 50])
    pointeur(zone, 'pointerdown', [60, 60])
    pointeur(zone, 'pointerup', [60, 60])

    expect(actionsEmises(zone)).toMatchObject([
      { id: 3, fin: true, points: [[50, 50]] },
      { id: 4, fin: true, points: [[60, 60]] },
    ])
  })

  it('prend aussi les points que le navigateur a regroupes entre deux evenements', async () => {
    const zone = monter()
    await nextTick()
    pointeur(zone, 'pointerdown', [10, 10])
    pointeur(zone, 'pointermove', [30, 10], {
      regroupes: [
        [15, 10],
        [20, 10],
        [30, 10],
      ],
    })
    pointeur(zone, 'pointerup', [30, 10])
    expect(actionsEmises(zone)[0]).toMatchObject({
      points: [
        [10, 10],
        [15, 10],
        [20, 10],
        [30, 10],
      ],
    })
  })

  it('ferme tout de suite le trait qui atteint 480 points et continue dans un autre', async () => {
    const zone = monter()
    await nextTick()
    pointeur(zone, 'pointerdown', [0, 100])
    const points = Array.from({ length: 500 }, (_, k) => [k % 320, 100] as [number, number])
    pointeur(zone, 'pointermove', [499 % 320, 100], { regroupes: points.slice(1) })
    const envoyes = actionsEmises(zone)
    expect(envoyes).toHaveLength(1)
    expect(envoyes[0]).toMatchObject({ id: 1, fin: true })
    pointeur(zone, 'pointerup', [499 % 320, 100])
    expect(actionsEmises(zone).at(-1)).toMatchObject({ id: 2, fin: true })
  })

  it('un doigt qui ne dessine pas : un deuxieme doigt, un bouton droit ou un mouvement sans appui ne font rien', async () => {
    const zone = monter()
    await nextTick()
    pointeur(zone, 'pointermove', [20, 20], { genre: 'mouse' })
    pointeur(zone, 'pointerdown', [10, 10], { genre: 'mouse', bouton: 2 })
    expect(setPointerCapture).not.toHaveBeenCalled()

    pointeur(zone, 'pointerdown', [10, 10], { id: 1 })
    pointeur(zone, 'pointerdown', [200, 200], { id: 2 })
    pointeur(zone, 'pointermove', [220, 220], { id: 2 })
    pointeur(zone, 'pointerup', [220, 220], { id: 2 })
    expect(actionsEmises(zone)).toEqual([])

    pointeur(zone, 'pointerup', [10, 10], { id: 1 })
    expect(actionsEmises(zone)).toMatchObject([{ id: 1, points: [[10, 10]] }])
  })

  it('le systeme reprend la main (pointercancel) : un trait deja envoye est ferme, sinon on oublie', async () => {
    const zone = monter()
    await nextTick()

    pointeur(zone, 'pointerdown', [10, 10])
    pointeur(zone, 'pointermove', [20, 10])
    pointeur(zone, 'pointercancel', [20, 10])
    expect(actionsEmises(zone)).toEqual([])
    vi.advanceTimersByTime(500)
    expect(actionsEmises(zone)).toEqual([])
    expect(couleur(15, 10)).toBe(PALETTES.clair[0])

    pointeur(zone, 'pointerdown', [10, 50])
    pointeur(zone, 'pointermove', [20, 50])
    vi.advanceTimersByTime(100)
    pointeur(zone, 'pointermove', [30, 50])
    pointeur(zone, 'lostpointercapture', [30, 50])
    expect(actionsEmises(zone)).toHaveLength(2)
    expect(actionsEmises(zone)[1]).toMatchObject({ fin: true })

    // Un lostpointercapture apres la fin normale n'envoie rien de plus.
    pointeur(zone, 'pointerdown', [10, 80])
    pointeur(zone, 'pointerup', [10, 80])
    const avant = actionsEmises(zone).length
    pointeur(zone, 'lostpointercapture', [10, 80])
    expect(actionsEmises(zone)).toHaveLength(avant)
  })

  it('dessine meme quand le navigateur refuse de garder le doigt sur la zone', async () => {
    setPointerCapture.mockImplementation(() => {
      throw new DOMException('pointeur inconnu', 'NotFoundError')
    })
    releasePointerCapture.mockImplementation(() => {
      throw new DOMException('pointeur inconnu', 'NotFoundError')
    })
    const zone = monter()
    await nextTick()
    pointeur(zone, 'pointerdown', [10, 10])
    pointeur(zone, 'pointerup', [12, 10])
    expect(actionsEmises(zone)).toMatchObject([
      {
        id: 1,
        fin: true,
        points: [
          [10, 10],
          [12, 10],
        ],
      },
    ])
  })

  it('se demonte sans rien laisser tourner', async () => {
    const zone = monter()
    await nextTick()
    pointeur(zone, 'pointerdown', [10, 10])
    pointeur(zone, 'pointermove', [20, 10])
    zone.unmount()
    vi.advanceTimersByTime(1000)
    expect(actionsEmises(zone)).toEqual([])
  })

  it('refuse le menu contextuel (appui long du doigt, bouton droit)', async () => {
    const zone = monter()
    const evenement = new Event('contextmenu', { cancelable: true, bubbles: true })
    zone.get('canvas').element.dispatchEvent(evenement)
    expect(evenement.defaultPrevented).toBe(true)
  })
})

describe('ZoneDessin : formes et pot de peinture', () => {
  it('une forme s’etire sous le doigt, puis est envoyee une seule fois au relachement', async () => {
    const zone = monter()
    await nextTick()
    await zone.get('button[aria-label="Carré"]').trigger('click')
    await zone.get('button[aria-label="rouge"]').trigger('click')

    pointeur(zone, 'pointerdown', [100, 100])
    pointeur(zone, 'pointermove', [140, 130])
    // L'apercu est la, mais rien n'est envoye (meme apres un battement)
    expect(couleur(120, 115)).toBe(PALETTES.clair[4])
    vi.advanceTimersByTime(500)
    expect(actionsEmises(zone)).toEqual([])

    pointeur(zone, 'pointerup', [150, 140])
    expect(actionsEmises(zone)).toEqual([
      {
        op: 'forme',
        forme: 'carre',
        x0: 100,
        y0: 100,
        x1: 150,
        y1: 140,
        couleur: 4,
        epaisseur: 1,
        plein: true,
      },
    ])
  })

  it('un simple toucher d’une forme ne dessine rien', async () => {
    const zone = monter()
    await nextTick()
    await zone.get('button[aria-label="Rond"]').trigger('click')
    pointeur(zone, 'pointerdown', [100, 100])
    pointeur(zone, 'pointerup', [100, 100])
    expect(actionsEmises(zone)).toEqual([])
  })

  it('le contour, l’epaisseur et le triangle se retrouvent dans l’action', async () => {
    const zone = monter()
    await nextTick()
    await zone.get('button[aria-label="Triangle"]').trigger('click')
    await zone
      .findAll('button')
      .find((b) => b.text() === 'Contour')!
      .trigger('click')
    await zone.get('button[aria-label="Épais"]').trigger('click')
    pointeur(zone, 'pointerdown', [10, 10])
    pointeur(zone, 'pointerup', [60, 60])
    expect(actionsEmises(zone)).toMatchObject([
      { op: 'forme', forme: 'triangle', epaisseur: 3, plein: false, couleur: 1 },
    ])
  })

  it('le pot de peinture remplit la case ou le doigt se leve', async () => {
    const zone = monter()
    await nextTick()
    await zone.get('button[aria-label="Pot de peinture"]').trigger('click')
    await zone.get('button[aria-label="bleu foncé"]').trigger('click')
    pointeur(zone, 'pointerdown', [100, 100])
    pointeur(zone, 'pointermove', [120, 130])
    expect(actionsEmises(zone)).toEqual([])
    pointeur(zone, 'pointerup', [121, 131])
    expect(actionsEmises(zone)).toEqual([{ op: 'remplir', x: 121, y: 131, couleur: 11 }])
  })
})

describe('ZoneDessin : annuler', () => {
  it('ne propose d’annuler que s’il y a un dessin, et envoie « annuler »', async () => {
    const { zone, actions } = monterAvecEcho()
    await nextTick()
    const annuler = zone.get('button[aria-label="Annuler"]')
    expect(annuler.attributes('disabled')).toBeDefined()
    await annuler.trigger('click')
    expect(actions).toEqual([])

    pointeur(zone, 'pointerdown', [10, 10])
    pointeur(zone, 'pointerup', [10, 10])
    await nextTick()
    expect(actions).toHaveLength(1)
    expect(annuler.attributes('disabled')).toBeUndefined()

    await annuler.trigger('click')
    expect(actions.at(-1)).toEqual({ op: 'annuler' })
    // Le dessin est defait, et il n'y a plus rien a annuler
    await nextTick()
    expect(couleur(10, 10)).toBe(PALETTES.clair[0])
    expect(annuler.attributes('disabled')).toBeDefined()
  })

  it('le dessinateur qui revient (la liste est deja pleine) peut annuler ce qu’il avait fait', async () => {
    const zone = monter([remplir(5, 5, 4)])
    await nextTick()
    await zone.get('button[aria-label="Annuler"]').trigger('click')
    expect(actionsEmises(zone)).toEqual([{ op: 'annuler' }])
  })
})

describe('ZoneDessin : lecture seule', () => {
  it('montre le dessin sans barre d’outils et ne laisse rien dessiner', async () => {
    const zone = monter([remplir(5, 5, 4)], true)
    await nextTick()
    expect(couleur(100, 100)).toBe(PALETTES.clair[4])
    expect(zone.find('button').exists()).toBe(false)
    expect(zone.get('canvas').attributes('aria-label')).toBe('Le dessin en cours')
    expect(zone.get('canvas').classes()).not.toContain('touch-none')

    pointeur(zone, 'pointerdown', [10, 10])
    pointeur(zone, 'pointermove', [50, 10])
    pointeur(zone, 'pointerup', [50, 10])
    vi.advanceTimersByTime(500)
    expect(actionsEmises(zone)).toEqual([])
    expect(setPointerCapture).not.toHaveBeenCalled()
  })

  it('suit le dessin qui se fait, action par action', async () => {
    const zone = monter([], true)
    await nextTick()
    await zone.setProps({ actions: [trait([[30, 30]])] })
    expect(couleur(30, 30)).toBe(PALETTES.clair[1])
  })

  it('passer en lecture au milieu d’un geste le coupe proprement', async () => {
    const zone = monter()
    await nextTick()
    pointeur(zone, 'pointerdown', [10, 10])
    pointeur(zone, 'pointermove', [20, 10])
    vi.advanceTimersByTime(100)
    pointeur(zone, 'pointermove', [30, 10])

    await zone.setProps({ lecture: true })
    expect(actionsEmises(zone)).toHaveLength(2)
    expect(actionsEmises(zone)[1]).toMatchObject({ fin: true })
    vi.advanceTimersByTime(500)
    expect(actionsEmises(zone)).toHaveLength(2)

    // Et redevenir dessinateur ne change rien a ce qu'il y a deja : pas de geste fantome
    await zone.setProps({ lecture: false })
    pointeur(zone, 'pointerup', [30, 10])
    expect(actionsEmises(zone)).toHaveLength(2)
  })

  it('passer en lecture sans geste ne fait rien', async () => {
    const zone = monter()
    await nextTick()
    await zone.setProps({ lecture: true })
    expect(actionsEmises(zone)).toEqual([])
  })
})

describe('BarreOutilsDessin', () => {
  function barre(outil = 'crayon' as 'crayon' | 'carre' | 'rond' | 'triangle' | 'pot') {
    return mount(BarreOutilsDessin, {
      props: {
        theme: 'clair',
        peutAnnuler: true,
        outil,
        couleur: 1,
        epaisseur: 1,
        plein: true,
      },
    })
  }

  it('a des noms accessibles et dit son etat par aria-pressed, jamais par la couleur seule', () => {
    const b = barre()
    const nom = (bouton: { attributes(n: string): string | undefined }) =>
      bouton.attributes('aria-label')
    const noms = b.findAll('button').map(nom)
    expect(noms.filter((n) => n !== undefined)).toEqual(
      expect.arrayContaining([
        'Crayon',
        'Carré',
        'Rond',
        'Triangle',
        'Pot de peinture',
        'Annuler',
        'Très fin',
        'Fin',
        'Moyen',
        'Épais',
        'blanc (gomme)',
        'noir',
        'bleu foncé',
      ]),
    )
    expect(b.get('button[aria-label="Crayon"]').attributes('aria-pressed')).toBe('true')
    expect(b.get('button[aria-label="Rond"]').attributes('aria-pressed')).toBe('false')
    expect(b.get('button[aria-label="noir"]').attributes('aria-pressed')).toBe('true')
    expect(b.get('button[aria-label="Fin"]').attributes('aria-pressed')).toBe('true')
    expect(b.findAll('button')).toHaveLength(5 + 1 + 4 + 2 + 16)
  })

  it('a seize couleurs qui sont celles du theme, et une coche lisible sur la couleur choisie', () => {
    for (const theme of ['clair', 'sombre'] as const) {
      const b = mount(BarreOutilsDessin, {
        props: {
          theme,
          peutAnnuler: false,
          outil: 'crayon',
          couleur: 4,
          epaisseur: 0,
          plein: true,
        },
      })
      const pastilles = b.findAll('[aria-label="Couleurs"] button > span')
      expect(pastilles).toHaveLength(16)
      pastilles.forEach((pastille, indice) => {
        const teinte = PALETTES[theme][indice]!
        expect((pastille.element as HTMLElement).style.backgroundColor).not.toBe('')
        expect(pastille.find('svg').exists()).toBe(indice === 4)
        expect(teinteSur(teinte)).toMatch(/^#[0-9A-F]{6}$/)
      })
      expect(b.get('button[aria-label="Annuler"]').attributes('disabled')).toBeDefined()
    }
  })

  it('Contour et Plein ne servent que pour une forme', () => {
    const contour = (b: ReturnType<typeof barre>) =>
      b.findAll('button').find((x) => x.text() === 'Contour')!
    expect(contour(barre('crayon')).attributes('disabled')).toBeDefined()
    expect(contour(barre('pot')).attributes('disabled')).toBeDefined()
    expect(contour(barre('rond')).attributes('disabled')).toBeUndefined()
    expect(contour(barre('rond')).attributes('aria-pressed')).toBe('false')
  })

  it('choisit un outil, une epaisseur, une couleur, plein ou contour, et annule', async () => {
    const outil = ref<'crayon' | 'carre' | 'rond' | 'triangle' | 'pot'>('rond')
    const couleur = ref(1)
    const epaisseur = ref(1)
    const plein = ref(true)
    const annulations = vi.fn<() => void>()
    const b = mount(BarreOutilsDessin, {
      props: {
        theme: 'clair',
        peutAnnuler: true,
        outil: outil.value,
        'onUpdate:outil': (v: typeof outil.value) => (outil.value = v),
        couleur: couleur.value,
        'onUpdate:couleur': (v: number) => (couleur.value = v),
        epaisseur: epaisseur.value,
        'onUpdate:epaisseur': (v: number) => (epaisseur.value = v),
        plein: plein.value,
        'onUpdate:plein': (v: boolean) => (plein.value = v),
        onAnnuler: annulations,
      },
    })
    await b.get('button[aria-label="Triangle"]').trigger('click')
    await b.get('button[aria-label="Épais"]').trigger('click')
    await b.get('button[aria-label="violet"]').trigger('click')
    await b
      .findAll('button')
      .find((x) => x.text() === 'Contour')!
      .trigger('click')
    await b.get('button[aria-label="Annuler"]').trigger('click')
    expect([outil.value, epaisseur.value, couleur.value, plein.value]).toEqual([
      'triangle',
      3,
      12,
      false,
    ])
    expect(annulations).toHaveBeenCalledTimes(1)
    await b
      .findAll('button')
      .find((x) => x.text() === 'Plein')!
      .trigger('click')
    expect(plein.value).toBe(true)
  })
})

describe('IconeDessin', () => {
  const NOMS: NomIconeDessin[] = [
    'crayon',
    'carre',
    'rond',
    'triangle',
    'pot',
    'annuler',
    'contour',
    'plein',
    'coche',
  ]

  it.each(NOMS)(
    '« %s » est un dessin decoratif : cache aux lecteurs d’ecran, jamais pris au clavier',
    (nom) => {
      const icone = mount(IconeDessin, { props: { nom } })
      const svg = icone.get('svg')
      expect(svg.attributes('aria-hidden')).toBe('true')
      expect(svg.attributes('focusable')).toBe('false')
      expect(svg.findAll('path, rect, circle, polygon, line, polyline').length).toBeGreaterThan(0)
    },
  )
})

describe('useThemeCourant', () => {
  function monterThemeAvecSysteme(sombre: boolean) {
    const ecouteurs = new Set<() => void>()
    const media = {
      matches: sombre,
      addEventListener: (_: string, ecouteur: () => void) => ecouteurs.add(ecouteur),
      removeEventListener: (_: string, ecouteur: () => void) => ecouteurs.delete(ecouteur),
    }
    vi.stubGlobal('matchMedia', () => media)
    const racine = ref<HTMLElement | null>(null)
    let theme!: ReturnType<typeof useThemeCourant>
    const composant = mount(
      {
        template: '<div ref="racine" />',
        setup: () => {
          theme = useThemeCourant(racine)
          return { racine }
        },
      },
      { attachTo: document.body },
    )
    return { composant, theme, media, ecouteurs }
  }

  afterEach(() => vi.unstubAllGlobals())

  it('suit le systeme quand rien n’est force, y compris quand il change', () => {
    const { composant, theme, media, ecouteurs } = monterThemeAvecSysteme(true)
    expect(theme.value).toBe('sombre')
    media.matches = false
    ecouteurs.forEach((ecouteur) => ecouteur())
    expect(theme.value).toBe('clair')
    composant.unmount()
    expect(ecouteurs.size).toBe(0)
  })

  it('prefere un theme force par un parent au theme du systeme', () => {
    document.body.setAttribute('data-theme', 'clair')
    const { composant, theme } = monterThemeAvecSysteme(true)
    expect(theme.value).toBe('clair')
    composant.unmount()
    document.body.removeAttribute('data-theme')
  })

  it('sans matchMedia, reste en clair', () => {
    vi.stubGlobal('matchMedia', undefined)
    const racine = ref<HTMLElement | null>(null)
    let theme!: ReturnType<typeof useThemeCourant>
    const composant = mount({
      template: '<div ref="racine" />',
      setup: () => {
        theme = useThemeCourant(racine)
        return { racine }
      },
    })
    expect(theme.value).toBe('clair')
    composant.unmount()
  })
})
