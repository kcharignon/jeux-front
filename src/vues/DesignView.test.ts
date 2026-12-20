import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import DesignView from './DesignView.vue'

describe('DesignView', () => {
  it('montre le catalogue : couleurs, composants et la planche de contact claire et sombre', async () => {
    // Given le catalogue public
    const page = mount(DesignView)
    await vi.waitFor(() => expect(page.findAll('[data-planche] svg')).toHaveLength(14))

    // Then il a un seul titre, les composants et les deux planches (une piece par theme)
    expect(page.findAll('h1')).toHaveLength(1)
    expect(page.findAll('button').length).toBeGreaterThanOrEqual(4)
    expect(page.find('[data-planche="clair"]').attributes('data-theme')).toBe('clair')
    expect(page.find('[data-planche="sombre"]').attributes('data-theme')).toBe('sombre')
    expect(page.findAll('[data-planche="clair"] svg')).toHaveLength(7)
    expect(page.findAll('[data-planche="sombre"] svg')).toHaveLength(7)
  })
})
