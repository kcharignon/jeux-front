import { expect, test, type Locator, type Page } from '@playwright/test'

import { HAUTEUR, LARGEUR, PALETTES } from '../src/fonctionnalites/dessin'
import { verifierAccessibilite, verifierSansDebordement } from './aides'

// L'interface de dessin (JF-015) dans de vrais navigateurs : souris et doigt, jamais l'un a la place de l'autre. On regarde les
// PIXELS du canevas (c'est ce que le joueur voit), pas des classes ou des evenements. La page « atelier » ne parle a aucun
// serveur : elle garde les actions que la zone emet et les lui rend, comme le fera la manche.
const ATELIER = '/design/dessin'
const CLAIR = PALETTES.clair

interface Case {
  readonly x: number
  readonly y: number
}

/** Une feuille de dessin vue de l'ecran : traduit des cases de la grille en points de l'ecran et relit les pixels. */
class Feuille {
  constructor(readonly page: Page) {}

  get canevas(): Locator {
    return this.page.locator('canvas')
  }

  async ecran(c: Case): Promise<{ x: number; y: number }> {
    const boite = await this.canevas.boundingBox()
    if (boite === null) throw new Error('le canevas n’est pas affiche')
    return {
      x: boite.x + ((c.x + 0.5) * boite.width) / LARGEUR,
      y: boite.y + ((c.y + 0.5) * boite.height) / HAUTEUR,
    }
  }

  /** La couleur (#RRGGBB) du pixel du canevas a cette case. */
  async couleur(c: Case): Promise<string> {
    return this.canevas.evaluate((canevas, { x, y }) => {
      const donnees = (canevas as HTMLCanvasElement).getContext('2d')!.getImageData(x, y, 1, 1).data
      const hex = (v: number | undefined) => (v ?? 0).toString(16).padStart(2, '0')
      return `#${hex(donnees[0])}${hex(donnees[1])}${hex(donnees[2])}`.toUpperCase()
    }, c)
  }

  async glisserSouris(de: Case, vers: Case): Promise<void> {
    const depart = await this.ecran(de)
    const arrivee = await this.ecran(vers)
    await this.page.mouse.move(depart.x, depart.y)
    await this.page.mouse.down()
    await this.page.mouse.move(arrivee.x, arrivee.y, { steps: 12 })
    await this.page.mouse.up()
  }

  /** Un doigt pose en `de`, glisse jusqu'en `vers` et se leve (Chromium : evenements tactiles reels, comme sur un telephone). */
  async glisserDoigt(de: Case, vers: Case): Promise<void> {
    const depart = await this.ecran(de)
    const arrivee = await this.ecran(vers)
    const cdp = await this.page.context().newCDPSession(this.page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [depart] })
    const etapes = 12
    for (let k = 1; k <= etapes; k++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          {
            x: depart.x + ((arrivee.x - depart.x) * k) / etapes,
            y: depart.y + ((arrivee.y - depart.y) * k) / etapes,
          },
        ],
      })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  }

  bouton(nom: string): Locator {
    return this.page.getByRole('button', { name: nom, exact: true })
  }

  async choisir(nom: string): Promise<void> {
    await this.bouton(nom).click()
    await expect(this.bouton(nom)).toHaveAttribute('aria-pressed', 'true')
  }
}

type Glisser = (feuille: Feuille, de: Case, vers: Case) => Promise<void>

/** Le meme scenario avec la souris ou avec le doigt : trait, rond plein, carre puis pot de peinture, annuler. */
async function parcours(feuille: Feuille, glisser: Glisser): Promise<void> {
  const blanc = CLAIR[0]!
  const noir = CLAIR[1]!
  const rouge = CLAIR[4]!
  const bleu = CLAIR[11]!

  // Une feuille vierge : rien a annuler.
  await expect(feuille.bouton('Annuler')).toBeDisabled()
  expect(await feuille.couleur({ x: 80, y: 40 })).toBe(blanc)

  // Un trait au crayon (noir, moyen) : tout le long, et pas a cote.
  await feuille.choisir('Moyen')
  await glisser(feuille, { x: 40, y: 40 }, { x: 120, y: 40 })
  for (const x of [41, 80, 119]) expect(await feuille.couleur({ x, y: 40 })).toBe(noir)
  expect(await feuille.couleur({ x: 80, y: 70 })).toBe(blanc)
  await expect(feuille.bouton('Annuler')).toBeEnabled()

  // Un rond plein, bleu fonce : le milieu est colore, les coins de la boite non.
  await feuille.choisir('Rond')
  await feuille.choisir('Plein')
  await feuille.choisir('bleu foncé')
  await glisser(feuille, { x: 160, y: 60 }, { x: 240, y: 140 })
  expect(await feuille.couleur({ x: 200, y: 100 })).toBe(bleu)
  expect(await feuille.couleur({ x: 163, y: 63 })).toBe(blanc)

  // Un carre en contour (noir, fin), puis le pot de peinture rouge DANS le carre : le rouge reste dedans.
  await feuille.choisir('Carré')
  await feuille.choisir('Contour')
  await feuille.choisir('noir')
  await feuille.choisir('Fin')
  await glisser(feuille, { x: 40, y: 140 }, { x: 120, y: 220 })
  expect(await feuille.couleur({ x: 80, y: 180 })).toBe(blanc)
  await feuille.choisir('Pot de peinture')
  await feuille.choisir('rouge')
  await glisser(feuille, { x: 80, y: 180 }, { x: 80, y: 180 })
  expect(await feuille.couleur({ x: 80, y: 180 })).toBe(rouge)
  expect(await feuille.couleur({ x: 45, y: 145 })).toBe(rouge)
  expect(await feuille.couleur({ x: 20, y: 180 })).toBe(blanc)
  expect(await feuille.couleur({ x: 40, y: 180 })).toBe(noir)

  // Annuler defait le dernier dessin (le pot), puis le carre, puis le rond, puis le trait ; et plus rien ensuite.
  await feuille.bouton('Annuler').click()
  expect(await feuille.couleur({ x: 80, y: 180 })).toBe(blanc)
  expect(await feuille.couleur({ x: 40, y: 180 })).toBe(noir)
  await feuille.bouton('Annuler').click()
  expect(await feuille.couleur({ x: 40, y: 180 })).toBe(blanc)
  expect(await feuille.couleur({ x: 200, y: 100 })).toBe(bleu)
  await feuille.bouton('Annuler').click()
  expect(await feuille.couleur({ x: 200, y: 100 })).toBe(blanc)
  expect(await feuille.couleur({ x: 80, y: 40 })).toBe(noir)
  await feuille.bouton('Annuler').click()
  expect(await feuille.couleur({ x: 80, y: 40 })).toBe(blanc)
  await expect(feuille.bouton('Annuler')).toBeDisabled()
}

test.describe('au doigt, sur telephone', () => {
  test('trait, rond plein, pot de peinture dans une forme et annuler', async ({ page }) => {
    await page.goto(ATELIER)
    const feuille = new Feuille(page)
    await parcours(feuille, (f, de, vers) => f.glisserDoigt(de, vers))
    // Tout est defait : la feuille est a nouveau vierge.
    expect(await feuille.couleur({ x: 80, y: 40 })).toBe(CLAIR[0])
  })

  test('un simple toucher du pot de peinture remplit la zone, un toucher du crayon pose un point @webkit', async ({
    page,
  }) => {
    await page.goto(ATELIER)
    const feuille = new Feuille(page)

    // Un toucher du crayon (gros, rouge) laisse un point rond.
    await feuille.choisir('Épais')
    await feuille.choisir('rouge')
    const point = await feuille.ecran({ x: 100, y: 100 })
    await page.touchscreen.tap(point.x, point.y)
    expect(await feuille.couleur({ x: 100, y: 100 })).toBe(CLAIR[4])
    expect(await feuille.couleur({ x: 150, y: 100 })).toBe(CLAIR[0])

    // Un toucher du pot, vert, sur le fond : toute la feuille (sauf le point) devient verte.
    await feuille.choisir('Pot de peinture')
    await feuille.choisir('vert foncé')
    const fond = await feuille.ecran({ x: 250, y: 200 })
    await page.touchscreen.tap(fond.x, fond.y)
    expect(await feuille.couleur({ x: 250, y: 200 })).toBe(CLAIR[8])
    expect(await feuille.couleur({ x: 5, y: 5 })).toBe(CLAIR[8])
    expect(await feuille.couleur({ x: 100, y: 100 })).toBe(CLAIR[4])

    // Annuler : le vert part, le point reste.
    await feuille.bouton('Annuler').click()
    expect(await feuille.couleur({ x: 250, y: 200 })).toBe(CLAIR[0])
    expect(await feuille.couleur({ x: 100, y: 100 })).toBe(CLAIR[4])
  })

  test('le doigt qui glisse sur le dessin ne fait pas defiler la page', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await page.goto(ATELIER)
    const feuille = new Feuille(page)
    await feuille.glisserDoigt({ x: 20, y: 20 }, { x: 300, y: 220 })
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    // Et le trait est la, de bout en bout.
    expect(await feuille.couleur({ x: 160, y: 120 })).toBe(CLAIR[1])
  })
})

test('a la souris : trait, rond plein, pot de peinture dans une forme et annuler @bureau', async ({
  page,
}) => {
  await page.goto(ATELIER)
  const feuille = new Feuille(page)
  await parcours(feuille, (f, de, vers) => f.glisserSouris(de, vers))
  // Tout est defait : la feuille est a nouveau vierge.
  expect(await feuille.couleur({ x: 80, y: 40 })).toBe(CLAIR[0])
})

test('le bouton droit de la souris ne dessine pas @bureau', async ({ page }) => {
  await page.goto(ATELIER)
  const feuille = new Feuille(page)
  const depart = await feuille.ecran({ x: 40, y: 40 })
  const arrivee = await feuille.ecran({ x: 200, y: 40 })
  await page.mouse.move(depart.x, depart.y)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(arrivee.x, arrivee.y, { steps: 6 })
  await page.mouse.up({ button: 'right' })
  expect(await feuille.couleur({ x: 100, y: 40 })).toBe(CLAIR[0])
  await expect(feuille.bouton('Annuler')).toBeDisabled()
})

test('« Je regarde » montre le dessin tel que les autres le voient, sans outils ni geste', async ({
  page,
}) => {
  await page.goto(ATELIER)
  const feuille = new Feuille(page)
  await feuille.choisir('Moyen')
  await feuille.glisserDoigt({ x: 40, y: 120 }, { x: 280, y: 120 })
  expect(await feuille.couleur({ x: 160, y: 120 })).toBe(CLAIR[1])

  await page.getByRole('button', { name: 'Je regarde', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Le dessin en cours' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Outils de dessin' })).toHaveCount(0)
  expect(await feuille.couleur({ x: 160, y: 120 })).toBe(CLAIR[1])

  // Un doigt qui glisse ne dessine rien.
  await feuille.glisserDoigt({ x: 40, y: 200 }, { x: 280, y: 200 })
  expect(await feuille.couleur({ x: 160, y: 200 })).toBe(CLAIR[0])

  // « Tout effacer » repart d'une feuille vierge ; on peut redessiner.
  await page.getByRole('button', { name: 'Tout effacer', exact: true }).click()
  expect(await feuille.couleur({ x: 160, y: 120 })).toBe(CLAIR[0])
})

test('le theme sombre donne une feuille et des teintes de nuit', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(ATELIER)
  const feuille = new Feuille(page)
  expect(await feuille.couleur({ x: 10, y: 10 })).toBe(PALETTES.sombre[0])
  await feuille.choisir('rouge')
  await feuille.glisserDoigt({ x: 20, y: 20 }, { x: 200, y: 20 })
  expect(await feuille.couleur({ x: 100, y: 20 })).toBe(PALETTES.sombre[4])

  // Le theme change en direct : la feuille se repeint sans perdre le dessin.
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(() => feuille.couleur({ x: 10, y: 10 })).toBe(CLAIR[0])
  expect(await feuille.couleur({ x: 100, y: 20 })).toBe(CLAIR[4])
})

test('sur 360 x 640 : tout tient sans defiler, chaque commande fait au moins 44 px, aucune violation axe', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(ATELIER)
  const feuille = new Feuille(page)
  await expect(feuille.bouton('Pot de peinture')).toBeVisible()

  // Pas de defilement, ni vertical ni horizontal.
  const defilement = await page.evaluate(() => ({
    haut: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    gauche: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }))
  expect(defilement.haut).toBeLessThanOrEqual(0)
  expect(defilement.gauche).toBeLessThanOrEqual(0)

  // Le dessin est grand : au moins 320 px de large, dans le rapport 4/3.
  const zone = await feuille.canevas.boundingBox()
  expect(zone!.width).toBeGreaterThanOrEqual(320)
  expect(Math.abs(zone!.width / zone!.height - 4 / 3)).toBeLessThan(0.02)

  // Toutes les commandes se touchent du doigt : 44 px au moins, sans sortir de l'ecran.
  const boutons = page.getByRole('button')
  const nombre = await boutons.count()
  expect(nombre).toBeGreaterThanOrEqual(5 + 1 + 4 + 2 + 16)
  for (let k = 0; k < nombre; k++) {
    const boite = (await boutons.nth(k).boundingBox())!
    const nom =
      (await boutons.nth(k).getAttribute('aria-label')) ?? (await boutons.nth(k).innerText())
    expect(boite.width, `largeur de « ${nom} »`).toBeGreaterThanOrEqual(43.5)
    expect(boite.height, `hauteur de « ${nom} »`).toBeGreaterThanOrEqual(43.5)
    expect(boite.x + boite.width, `« ${nom} » sort a droite`).toBeLessThanOrEqual(360.5)
    expect(boite.y + boite.height, `« ${nom} » sort en bas`).toBeLessThanOrEqual(640.5)
  }

  // Accessibilite, clair et sombre : en dessinant, puis en regardant.
  await feuille.glisserDoigt({ x: 30, y: 30 }, { x: 200, y: 150 })
  await verifierAccessibilite(page)
  await verifierSansDebordement(page)
  await page.getByRole('button', { name: 'Je regarde', exact: true }).click()
  await verifierAccessibilite(page)
})
