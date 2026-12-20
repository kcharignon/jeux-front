import { afterEach, beforeEach, vi } from 'vitest'

import { consommerSorties, enregistrerSortie } from './sortie'

// Sortie propre (ADR 0007) : un console.warn ou un console.error pendant un test le fait echouer.
// Cela couvre aussi les avertissements de Vue et une cle de texte manquante (src/i18n).
beforeEach(() => {
  consommerSorties()
  for (const niveau of ['warn', 'error'] as const) {
    vi.spyOn(console, niveau).mockImplementation((...args: unknown[]) => {
      enregistrerSortie(`console.${niveau}(${args.map(String).join(' ')})`)
    })
  }
})

afterEach(() => {
  const restantes = consommerSorties()
  vi.restoreAllMocks()
  if (restantes.length > 0) {
    throw new Error(`Sortie interdite pendant le test :\n${restantes.join('\n')}`)
  }
})
