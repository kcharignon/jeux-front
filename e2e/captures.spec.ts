import { mkdirSync } from 'node:fs'

import { expect, test } from '@playwright/test'

// Captures REELLES a lire avant de conclure (make e2e-visual) : jamais comparees a une image de reference.
// Elles vont dans captures/ (ignore par git). Ce fichier ne tourne pas dans `make e2e`.
const TAILLES = [
  { nom: '360x640', largeur: 360, hauteur: 640 },
  { nom: '390x844', largeur: 390, hauteur: 844 },
  { nom: '1280x800', largeur: 1280, hauteur: 800 },
] as const
const THEMES = ['clair', 'sombre'] as const

mkdirSync('captures', { recursive: true })

for (const taille of TAILLES) {
  for (const theme of THEMES) {
    test(`design ${taille.nom} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      await page.goto('/design')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      // Les pieces sont chargees a la demande : on attend qu'elles soient toutes la.
      await expect(page.locator('[data-planche] svg')).toHaveCount(14)
      await page.screenshot({
        path: `captures/design-${taille.nom}-${theme}.png`,
        fullPage: true,
      })
    })
  }
}

test('planche de contact des illustrations, fonds clair et sombre', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 })
  await page.goto('/design')
  await expect(page.locator('[data-planche] svg')).toHaveCount(14)
  for (const planche of THEMES) {
    await page.locator(`[data-planche="${planche}"]`).screenshot({
      path: `captures/planche-${planche}.png`,
    })
  }
})

test('maquette des ecrans (docs/maquettes/ecrans.html), clair et sombre', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 })
  await page.goto('file:///app/docs/maquettes/ecrans.html')
  await expect(page.locator('.telephone')).toHaveCount(12)
  for (const theme of THEMES) {
    await page
      .locator(`[data-theme="${theme}"]`)
      .screenshot({ path: `captures/maquette-${theme}.png` })
  }
})
