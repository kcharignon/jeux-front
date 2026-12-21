import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

/** Accessibilite (axe, WCAG AA) de la page affichee, dans les deux themes : aucune violation toleree. */
export async function verifierAccessibilite(page: Page): Promise<void> {
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    // « Mouvement reduit » ramene les transitions a 0,01 ms mais elles ont quand meme besoin d'une image pour finir : sans cette
    // attente, axe peut lire un texte encore a la couleur de l'autre theme (faux contraste de 1,1 sur un fond qui a deja change).
    await page.evaluate(
      () =>
        new Promise<void>((fini) =>
          requestAnimationFrame(() => requestAnimationFrame(() => fini())),
        ),
    )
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
