import { expect, test } from '@playwright/test'

import { verifierAccessibilite, verifierSansDebordement } from './aides'

test('le catalogue de design est accessible dans les deux themes et tient dans 360 px', async ({
  page,
}) => {
  // Given le catalogue public, charge avec toutes ses illustrations
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/design')
  await expect(page.locator('[data-planche] svg')).toHaveCount(14)

  // Then aucune violation d'accessibilite (contrastes compris) en clair puis en sombre, et pas de debordement
  await verifierAccessibilite(page)
  await verifierSansDebordement(page)
})
