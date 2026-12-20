import { expect, test } from '@playwright/test'

test("le site s'ouvre sur l'ecran du pseudo sur un telephone", async ({ page }) => {
  // Given aucun back (jamais de vrai serveur en bout en bout), When on ouvre l'accueil
  await page.goto('/')

  // Then le titre est visible et la page tient dans 360 px sans defilement lateral
  await expect(page.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' })).toBeVisible()
  const debordement = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(debordement).toBeLessThanOrEqual(0)
})

test("le site s'ouvre sur l'ecran du pseudo sur Safari @webkit", async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' })).toBeVisible()
})

test("le site s'ouvre sur l'ecran du pseudo sur un grand ecran @bureau", async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' })).toBeVisible()
})
