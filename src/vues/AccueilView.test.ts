import { mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { describe, expect, it } from 'vitest'

import App from '../App.vue'
import { creerRouter } from '../router'

describe('AccueilView', () => {
  it('affiche le titre et la phrase de bienvenue', async () => {
    // Given un routeur reel sur l'accueil
    const router = creerRouter(createMemoryHistory())
    await router.push('/')
    await router.isReady()

    // When on monte l'application
    const page = mount(App, { global: { plugins: [router] } })

    // Then le titre et l'introduction sont ceux du fichier de textes
    expect(page.get('h1').text()).toBe('Soirée jeux')
    expect(page.text()).toContain('Des jeux de société en ligne, entre proches.')
  })
})
