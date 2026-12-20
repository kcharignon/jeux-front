import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

import type { Theme } from '../fonctionnalites/dessin'

/**
 * Le theme (clair ou sombre) qui s'applique a un element : celui force par `data-theme` sur lui ou un parent, sinon celui du
 * systeme (`prefers-color-scheme`). Se met a jour quand l'un ou l'autre change.
 */
export function useThemeCourant(racine: Ref<HTMLElement | null>): Ref<Theme> {
  const theme = ref<Theme>('clair')
  const systeme =
    typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
  let observateur: MutationObserver | undefined

  function lire() {
    const force = racine.value?.closest('[data-theme]')?.getAttribute('data-theme')
    theme.value = force === 'sombre' || (force !== 'clair' && systeme?.matches) ? 'sombre' : 'clair'
  }

  onMounted(() => {
    lire()
    systeme?.addEventListener('change', lire)
    observateur = new MutationObserver(lire)
    observateur.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
      subtree: true,
    })
  })
  onBeforeUnmount(() => {
    systeme?.removeEventListener('change', lire)
    observateur?.disconnect()
  })
  return theme
}
