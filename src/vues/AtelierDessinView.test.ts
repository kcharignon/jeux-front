import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { FauxBack } from '../../tests/faux-back'
import { monterApplication, type ApplicationMontee } from '../../tests/monter-application'
import { creerStubFauxBack } from '../../tests/stub-api'
import AtelierDessinView from './AtelierDessinView.vue'

// jsdom n'a pas de canevas 2D : un faux contexte suffit, on ne regarde ici que la page (la zone a ses propres tests).
beforeEach(() => {
  const contexte = {
    createImageData: (l: number, h: number) => ({
      width: l,
      height: h,
      data: new Uint8ClampedArray(l * h * 4),
    }),
    putImageData: vi.fn<() => void>(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => contexte) as never)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 320,
    height: 240,
  } as DOMRect)
})

let app: ApplicationMontee | null = null
afterEach(() => {
  app?.demonter()
  app = null
})

function dessiner(page: ReturnType<typeof mount>) {
  const canevas = page.get('canvas').element
  const evenement = (type: string, x: number, y: number) => {
    const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })
    Object.defineProperty(e, 'pointerId', { value: 1 })
    Object.defineProperty(e, 'pointerType', { value: 'touch' })
    canevas.dispatchEvent(e)
  }
  evenement('pointerdown', 10, 10)
  evenement('pointerup', 10, 10)
}

describe('AtelierDessinView', () => {
  it('montre la zone de dessin avec ses outils, un seul titre, et passe de « Je dessine » a « Je regarde »', async () => {
    // Given l'atelier
    const page = mount(AtelierDessinView, { attachTo: document.body })
    await nextTick()
    expect(page.findAll('h1')).toHaveLength(1)
    expect(page.get('h1').text()).toBe('Atelier de dessin')
    const [dessine, regarde] = page.findAll('[role="group"] button')
    expect(dessine!.attributes('aria-pressed')).toBe('true')
    expect(regarde!.attributes('aria-pressed')).toBe('false')
    expect(page.find('[aria-label="Outils de dessin"]').exists()).toBe(true)

    // When on regarde
    await regarde!.trigger('click')

    // Then les outils disparaissent, le dessin reste
    expect(dessine!.attributes('aria-pressed')).toBe('false')
    expect(regarde!.attributes('aria-pressed')).toBe('true')
    expect(page.find('[aria-label="Outils de dessin"]').exists()).toBe(false)
    expect(page.get('canvas').attributes('aria-label')).toBe('Le dessin en cours')

    // And on peut redessiner
    await dessine!.trigger('click')
    expect(page.find('[aria-label="Outils de dessin"]').exists()).toBe(true)
  })

  it('garde ce qu’on dessine et « Tout effacer » repart d’une feuille vierge', async () => {
    const page = mount(AtelierDessinView, { attachTo: document.body })
    await nextTick()
    const annuler = () => page.get('button[aria-label="Annuler"]')
    expect(annuler().attributes('disabled')).toBeDefined()

    dessiner(page)
    await nextTick()
    expect(annuler().attributes('disabled')).toBeUndefined()

    await page
      .findAll('button')
      .find((b) => b.text() === 'Tout effacer')!
      .trigger('click')
    expect(annuler().attributes('disabled')).toBeDefined()
  })

  it('est une page publique : un visiteur sans pseudo y arrive sans etre renvoye', async () => {
    app = await monterApplication(creerStubFauxBack(new FauxBack()), '/design/dessin')
    await new Promise((resolve) => setTimeout(resolve, 0))
    await app.attendre()
    expect(app.router.currentRoute.value.name).toBe('atelier-dessin')
    expect(app.page.text()).toContain('Atelier de dessin')
  })
})
