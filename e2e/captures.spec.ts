import { mkdirSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { brancherFauxBack } from './faux-back'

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

// Ecrans de la session (JF-004) : pseudo, accueil provisoire, pseudo long et pseudo d'emojis.
for (const taille of TAILLES) {
  for (const theme of THEMES) {
    test(`session ${taille.nom} ${theme}`, async ({ page, context }) => {
      await brancherFauxBack(context)
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })

      await page.goto('/')
      await expect(
        page.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' }),
      ).toBeVisible()
      await expect(page.locator('svg')).toBeVisible()
      await page.screenshot({ path: `captures/pseudo-${taille.nom}-${theme}.png` })

      await page.getByLabel('Ton pseudo').fill('Léa')
      await page.getByRole('button', { name: 'Continuer' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()
      await expect(page.locator('svg')).toBeVisible()
      await page.screenshot({ path: `captures/accueil-${taille.nom}-${theme}.png` })
    })
  }
}

test('session : pseudos limites (20 caracteres sans espace, 20 emojis) a 360 px', async ({
  page,
  context,
}) => {
  await brancherFauxBack(context)
  await page.setViewportSize({ width: 360, height: 640 })
  for (const [nom, pseudo] of [
    ['long', 'MaximilienAlexandreXY'.slice(0, 20)],
    ['emojis', '🎲'.repeat(20)],
  ] as const) {
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.getByLabel('Ton pseudo').fill(pseudo)
    await page.getByRole('button', { name: 'Continuer' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Salut')
    await page.screenshot({ path: `captures/accueil-pseudo-${nom}-360x640.png` })
  }
})

test('session : refus du pseudo, serveur occupe et session finie a 360 px', async ({
  page,
  context,
}) => {
  const { back } = await brancherFauxBack(context)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/')
  await page.getByLabel('Ton pseudo').fill('L')
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(page.getByText('Choisis un pseudo de 2 à 20 caractères.')).toBeVisible()
  await page.screenshot({ path: 'captures/pseudo-refuse-360x640.png' })

  back.forcerErreur = {
    statut: 429,
    corps: { error: { message: 'TROP_DE_REQUETES' } },
    entetes: { 'Retry-After': '30' },
  }
  await page.getByLabel('Ton pseudo').fill('Léa')
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(page.getByText('Beaucoup de monde arrive en même temps.')).toBeVisible()
  await page.screenshot({ path: 'captures/pseudo-trop-de-requetes-360x640.png' })

  back.forcerErreur = null
  back.joueurs.clear()
  await page.evaluate(() =>
    localStorage.setItem('sj.joueur', '0193f8a0-0000-7000-8000-0000000000ff'),
  )
  await page.goto('/')
  await expect(page.getByText('On ne te reconnaît plus.')).toBeVisible()
  await page.screenshot({ path: 'captures/pseudo-session-finie-360x640.png' })
})
