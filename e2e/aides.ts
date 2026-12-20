import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

/** Accessibilite (axe, WCAG AA) de la page affichee, dans les deux themes : aucune violation toleree. */
export async function verifierAccessibilite(page: Page): Promise<void> {
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    const resultat = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    expect(resultat.violations, `axe, theme ${theme}`).toEqual([])
  }
}

/** Rien ne depasse a droite : la page tient dans la largeur de l'ecran. */
export async function verifierSansDebordement(page: Page): Promise<void> {
  const debordement = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(debordement).toBeLessThanOrEqual(0)
}
