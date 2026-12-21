import { mkdirSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { FauxBack } from '../tests/faux-back'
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

// Ecrans de la salle (JF-005) : seul, a 8 (liste longue), puis les panneaux a 360 px.
async function entrerDansUneSalle(
  page: import('@playwright/test').Page,
  contexte: import('@playwright/test').BrowserContext,
  pseudos: string[],
) {
  const back = new FauxBack()
  const id = back.ajouterJoueur('Léa')
  await contexte.addInitScript(
    ([uuid]) => {
      localStorage.setItem('sj.joueur', uuid ?? '')
      localStorage.setItem('sj.pseudo', 'Léa')
    },
    [id],
  )
  back.ajouterSalle('K7M2QX', pseudos)
  const { tempsReel } = await brancherFauxBack(contexte, back)
  return { back, id, tempsReel }
}

for (const taille of TAILLES) {
  for (const theme of THEMES) {
    test(`salle ${taille.nom} ${theme}`, async ({ page, context }) => {
      await entrerDansUneSalle(page, context, [
        'Tom',
        'Zoé',
        'Max',
        'Inès',
        'Noa',
        'Eliott',
        'Sacha',
      ])
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      await page.goto('/salle/K7M2QX')
      await expect(page.getByText('8 joueurs sur 8')).toBeVisible()
      await expect(page.locator('svg').first()).toBeVisible()
      await page.screenshot({ path: `captures/salle-8-${taille.nom}-${theme}.png` })
      await page.screenshot({
        path: `captures/salle-8-${taille.nom}-${theme}-page.png`,
        fullPage: true,
      })
    })

    test(`salle seul ${taille.nom} ${theme}`, async ({ page, context }) => {
      const { back } = await entrerDansUneSalle(page, context, [])
      back.salles.delete('K7M2QX')
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      await page.goto('/')
      await page.getByRole('button', { name: 'Créer une salle' }).click()
      await expect(page.getByText('1 joueur sur 8')).toBeVisible()
      await expect(page.locator('svg').first()).toBeVisible()
      await page.screenshot({ path: `captures/salle-seul-${taille.nom}-${theme}.png` })
    })

    test(`accueil complet ${taille.nom} ${theme}`, async ({ page, context }) => {
      await entrerDansUneSalle(page, context, ['Tom'])
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      await page.goto('/')
      await expect(page.getByRole('button', { name: 'Créer une salle' })).toBeVisible()
      await expect(page.locator('svg').first()).toBeVisible()
      await page.screenshot({ path: `captures/accueil-salle-${taille.nom}-${theme}.png` })
    })
  }
}

test('salle : panneaux et dialogue a 360 px', async ({ page, context }) => {
  const { back } = await entrerDansUneSalle(page, context, ['Léa', 'Tom'])
  back.ajouterSalle(
    'P4R8TN',
    Array.from({ length: 8 }, (_, i) => `Joueur${i + 1}`),
  )
  back.ajouterSalle('H3W9YC', ['Zoé'])
  await page.setViewportSize({ width: 360, height: 640 })

  // salle inconnue
  await page.goto('/salle/W2X3Y4')
  await expect(page.getByText('Cette salle n’existe pas ou n’existe plus.')).toBeVisible()
  await expect(page.locator('svg').first()).toBeVisible()
  await page.screenshot({ path: 'captures/salle-introuvable-360x640.png' })

  // salle pleine
  await page.goto('/salle/P4R8TN')
  await expect(page.getByText('La salle est déjà pleine.')).toBeVisible()
  await page.screenshot({ path: 'captures/salle-pleine-360x640.png' })

  // pseudo deja pris (le joueur « Léa » existe deja dans la salle H3W9YC)
  back.ajouterMembre('H3W9YC', 'Lea')
  await page.goto('/salle/H3W9YC')
  await expect(page.getByText('Quelqu’un a déjà ce pseudo dans cette salle.')).toBeVisible()
  await page.screenshot({ path: 'captures/salle-pseudo-pris-360x640.png' })

  // deja dans une salle
  await page.getByLabel('Ton pseudo').fill('Léa2')
  await page.getByRole('button', { name: 'Rejoindre la salle' }).click()
  await expect(page.getByText('3 joueurs sur 8')).toBeVisible()
  await page.goto('/salle/K7M2QX')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Tu es déjà dans une salle' }),
  ).toBeVisible()
  await page.screenshot({ path: 'captures/salle-ailleurs-360x640.png' })

  // dialogue « Quitter la salle ? »
  await page.getByRole('button', { name: 'Rester dans ma salle' }).click()
  await expect(page.getByText('3 joueurs sur 8')).toBeVisible()
  await page.getByRole('button', { name: 'Quitter la salle' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.screenshot({ path: 'captures/salle-quitter-360x640.png' })
})

// « Changer de pseudo » (JF-012) : le dialogue dans une salle (vide, pseudo pris), sur l'accueil, clair et sombre.
for (const theme of THEMES) {
  for (const taille of [TAILLES[0], TAILLES[2]]) {
    test(`changer de pseudo ${taille.nom} ${theme}`, async ({ page, context }) => {
      const { back } = await entrerDansUneSalle(page, context, ['Tom', 'Max'])
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      await page.goto('/salle/K7M2QX')
      await expect(page.getByText('3 joueurs sur 8')).toBeVisible()
      await page.screenshot({ path: `captures/pseudo-ligne-${taille.nom}-${theme}.png` })

      await page.getByRole('button', { name: /Changer de pseudo/ }).click()
      const dialogue = page.getByRole('dialog', { name: 'Changer de pseudo' })
      await expect(dialogue.getByLabel('Ton pseudo')).toBeFocused()
      await page.screenshot({ path: `captures/changer-pseudo-${taille.nom}-${theme}.png` })

      await dialogue.getByLabel('Ton pseudo').fill('max')
      await dialogue.getByRole('button', { name: 'Enregistrer' }).click()
      await expect(dialogue.getByText('Choisis-en un autre.')).toBeVisible()
      await page.screenshot({ path: `captures/changer-pseudo-pris-${taille.nom}-${theme}.png` })

      expect(back.salles.get('K7M2QX')?.membres).toHaveLength(3)
    })
  }
}

test("changer de pseudo depuis l'accueil a 360 px", async ({ page, context }) => {
  await entrerDansUneSalle(page, context, ['Tom'])
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Changer de pseudo' })).toBeVisible()
  await page.screenshot({ path: 'captures/accueil-changer-360x640.png' })
  await page.getByRole('button', { name: 'Changer de pseudo' }).click()
  await expect(page.getByRole('dialog', { name: 'Changer de pseudo' })).toBeVisible()
  await page.screenshot({ path: 'captures/changer-pseudo-accueil-360x640.png' })
})

// « Copier le code » (JF-013) : le bouton a cote du code, la coche juste apres le toucher, puis le secours quand le
// presse-papiers refuse (le code se copie a la main), a 360 px et sur grand ecran, clair et sombre.
for (const theme of THEMES) {
  for (const taille of [TAILLES[0], TAILLES[2]]) {
    test(`copier le code ${taille.nom} ${theme}`, async ({ page, context }) => {
      await entrerDansUneSalle(page, context, ['Tom'])
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      await page.goto('/salle/K7M2QX')
      await expect(page.getByText('2 joueurs sur 8')).toBeVisible()
      await expect(page.locator('svg').first()).toBeVisible()
      await page.screenshot({ path: `captures/copier-code-${taille.nom}-${theme}.png` })

      await page.getByRole('button', { name: 'Copier le code' }).click()
      await expect(page.getByRole('status')).toHaveText('Code copié')
      await page.screenshot({ path: `captures/copier-code-copie-${taille.nom}-${theme}.png` })
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('K7M2QX')
    })
  }
}

test('copier le code : secours quand le presse-papiers refuse, a 360 px', async ({
  page,
  context,
}) => {
  await entrerDansUneSalle(page, context, ['Tom'])
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new DOMException('non', 'NotAllowedError')) },
      configurable: true,
    })
  })
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/salle/K7M2QX')
  await expect(page.getByText('2 joueurs sur 8')).toBeVisible()
  await page.getByRole('button', { name: 'Copier le code' }).click()
  await page.getByLabel('Code de la salle').focus()
  await expect(page.getByText('Copie le code à la main.')).toBeVisible()
  await page.screenshot({ path: 'captures/copier-code-a-la-main-360x640.png', fullPage: true })
})

// Interface de dessin (JF-015) : l'atelier sur 360 x 640 puis sur grand ecran, clair et sombre, en train de dessiner puis en
// lecture. Le dessin est fait a la souris par les memes gestes qu'un joueur : trait, formes pleines, contour, pot de peinture.
for (const theme of THEMES) {
  for (const taille of [TAILLES[0], TAILLES[2]]) {
    test(`atelier de dessin ${taille.nom} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      await page.goto('/design/dessin')
      const canevas = page.locator('canvas')
      await expect(canevas).toBeVisible()
      const boite = (await canevas.boundingBox())!
      const glisser = async (de: [number, number], vers: [number, number]) => {
        const point = ([x, y]: [number, number]) => ({
          x: boite.x + ((x + 0.5) * boite.width) / 320,
          y: boite.y + ((y + 0.5) * boite.height) / 240,
        })
        await page.mouse.move(point(de).x, point(de).y)
        await page.mouse.down()
        await page.mouse.move(point(vers).x, point(vers).y, { steps: 10 })
        await page.mouse.up()
      }
      const choisir = (nom: string) => page.getByRole('button', { name: nom, exact: true }).click()

      // La maison : mur (carre noir, rempli de beige au pot), toit (triangle rouge), soleil (rond jaune), herbe (trait vert).
      await choisir('Carré')
      await choisir('Contour')
      await choisir('Moyen')
      await choisir('noir')
      await glisser([90, 110], [200, 200])
      await choisir('Pot de peinture')
      await choisir('beige')
      await glisser([140, 150], [140, 150])
      await choisir('Triangle')
      await choisir('Plein')
      await choisir('rouge')
      await glisser([90, 108], [200, 0])
      await choisir('Rond')
      await choisir('jaune')
      await glisser([245, 20], [295, 70])
      await choisir('Crayon')
      await choisir('Épais')
      await choisir('vert foncé')
      await glisser([10, 215], [310, 215])
      await choisir('Fin')
      await choisir('bleu clair')
      await glisser([20, 30], [60, 24])
      await page.screenshot({ path: `captures/atelier-${taille.nom}-${theme}.png` })

      await page.getByRole('button', { name: 'Je regarde', exact: true }).click()
      await expect(page.getByRole('img', { name: 'Le dessin en cours' })).toBeVisible()
      await page.screenshot({ path: `captures/atelier-lecture-${taille.nom}-${theme}.png` })
    })
  }
}

// La salle en direct : pastilles « en ligne » / « hors ligne », bandeau de reconnexion, trop d'onglets.
for (const taille of TAILLES) {
  for (const theme of THEMES) {
    test(`salle en direct ${taille.nom} ${theme}`, async ({ page, context, browser, baseURL }) => {
      const { back, tempsReel } = await entrerDansUneSalle(page, context, ['Tom', 'Zoé', 'Max'])
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })

      // Zoé est connectee (son telephone est ouvert sur la salle) ; Tom et Max sont hors ligne
      const zoe = back.salles.get('K7M2QX')?.membres.find((m) => m.pseudo === 'Zoé')
      const contexteZoe = await browser.newContext({
        ...(baseURL === undefined ? {} : { baseURL }),
        locale: 'fr-FR',
      })
      await contexteZoe.addInitScript(
        ([uuid, nom]) => {
          localStorage.setItem('sj.joueur', uuid ?? '')
          localStorage.setItem('sj.pseudo', nom ?? '')
        },
        [zoe?.id ?? '', 'Zoé'],
      )
      await brancherFauxBack(contexteZoe, back, tempsReel)
      await (await contexteZoe.newPage()).goto('/salle/K7M2QX')

      await page.goto('/salle/K7M2QX')
      await expect(page.getByText('4 joueurs sur 8')).toBeVisible()
      await expect(page.getByText('Hors ligne')).toHaveCount(2)
      await page.screenshot({ path: `captures/salle-direct-${taille.nom}-${theme}.png` })

      // Le reseau tombe : le bandeau, la liste gardee
      tempsReel.injoignable = true
      tempsReel.couperToutes()
      await expect(page.getByText('On te reconnecte…')).toBeVisible()
      await page.screenshot({ path: `captures/salle-reconnexion-${taille.nom}-${theme}.png` })
      await contexteZoe.close()
    })
  }
}

test('salle en direct : trop d’onglets, a 360 px', async ({ page, context }) => {
  const { tempsReel } = await entrerDansUneSalle(page, context, ['Tom'])
  tempsReel.fermerProchainHelloAvec = 4003
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/salle/K7M2QX')
  await expect(page.getByText('Tu as trop d’onglets ouverts.')).toBeVisible()
  await page.screenshot({ path: 'captures/salle-trop-donglets-360x640.png' })
})

// Lancer une partie (JF-016) : la salle de l'hote (seul, puis avec un ami), celle d'un invite, la partie en cours et sa fin.
for (const taille of [TAILLES[0], TAILLES[2]]) {
  for (const theme of THEMES) {
    test(`lancer une partie ${taille.nom} ${theme}`, async ({
      page,
      context,
      browser,
      baseURL,
    }) => {
      const back = new FauxBack()
      back.ajouterSalle('K7M2QX', [])
      const lea = back.ajouterMembre('K7M2QX', 'Léa')
      await context.addInitScript(
        ([uuid]) => {
          localStorage.setItem('sj.joueur', uuid ?? '')
          localStorage.setItem('sj.pseudo', 'Léa')
        },
        [lea],
      )
      const { tempsReel } = await brancherFauxBack(context, back)
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      const photo = (nom: string) =>
        page.screenshot({ path: `captures/${nom}-${taille.nom}-${theme}.png` })

      // L'hote, seul : « Lancer » est grise, la raison est dite, « Inviter » est le bouton principal
      await page.goto('/salle/K7M2QX')
      await expect(page.getByText('Il faut au moins 2 joueurs.')).toBeVisible()
      await photo('lancer-seul')

      // Un ami arrive : « Lancer » devient le bouton principal
      const contexteTom = await browser.newContext({
        ...(baseURL === undefined ? {} : { baseURL }),
        locale: 'fr-FR',
        viewport: { width: 360, height: 640 },
        colorScheme: theme === 'clair' ? 'light' : 'dark',
      })
      const tom = back.ajouterMembre('K7M2QX', 'Tom')
      await contexteTom.addInitScript(
        ([uuid]) => {
          localStorage.setItem('sj.joueur', uuid ?? '')
          localStorage.setItem('sj.pseudo', 'Tom')
        },
        [tom],
      )
      await brancherFauxBack(contexteTom, back, tempsReel)
      const pageTom = await contexteTom.newPage()
      await pageTom.goto('/salle/K7M2QX')
      await expect(page.getByRole('button', { name: 'Lancer Dessine des mots' })).toBeEnabled()
      await photo('lancer-pret')
      await pageTom.screenshot({ path: `captures/lancer-invite-${taille.nom}-${theme}.png` })

      // La partie est lancee : l'ecran de jeu (provisoire), puis la salle avec « Retour dans la partie »
      await page.getByRole('button', { name: 'Lancer Dessine des mots' }).click()
      await expect(
        page.getByRole('heading', { level: 1, name: 'Choisis un mot à dessiner.' }),
      ).toBeVisible()
      await photo('lancer-en-cours')
      await page.getByRole('button', { name: 'Retour à la salle' }).click()
      await expect(page.getByRole('button', { name: 'Retour dans la partie' })).toBeVisible()
      await photo('lancer-salle-en-cours')

      // Elle finit : « Rejouer » pour l'hote, l'attente pour l'invite
      await page.getByRole('button', { name: 'Retour dans la partie' }).click()
      back.terminerPartie('K7M2QX')
      await expect(page.getByRole('button', { name: 'Rejouer' })).toBeVisible()
      await photo('lancer-fin-hote')
      await expect(pageTom.getByText('L’hôte peut relancer une partie.')).toBeVisible()
      await pageTom.screenshot({ path: `captures/lancer-fin-invite-${taille.nom}-${theme}.png` })
      await contexteTom.close()
    })
  }
}

// « Dessine des mots » (JF-007) : le tour entier vu par Lea (elle dessine), Tom (il devine) et Zoe (arrivee en retard, elle regarde).
for (const taille of [TAILLES[0], TAILLES[2]]) {
  for (const theme of THEMES) {
    test(`dessine des mots ${taille.nom} ${theme}`, async ({ page, context, browser, baseURL }) => {
      const back = new FauxBack()
      back.ajouterSalle('K7M2QX', [])
      const lea = back.ajouterMembre('K7M2QX', 'Léa')
      const tom = back.ajouterMembre('K7M2QX', 'Tom')
      await context.addInitScript(
        ([uuid]) => {
          localStorage.setItem('sj.joueur', uuid ?? '')
          localStorage.setItem('sj.pseudo', 'Léa')
        },
        [lea],
      )
      const { tempsReel } = await brancherFauxBack(context, back)
      await page.setViewportSize({ width: taille.largeur, height: taille.hauteur })
      await page.emulateMedia({ colorScheme: theme === 'clair' ? 'light' : 'dark' })
      const photo = (nom: string) =>
        page.screenshot({ path: `captures/jeu-${nom}-${taille.nom}-${theme}.png` })

      const autre = async (uuid: string, pseudo: string) => {
        const contexte = await browser.newContext({
          ...(baseURL === undefined ? {} : { baseURL }),
          locale: 'fr-FR',
          viewport: { width: taille.largeur, height: taille.hauteur },
          colorScheme: theme === 'clair' ? 'light' : 'dark',
        })
        await contexte.addInitScript(
          ([id, nom]) => {
            localStorage.setItem('sj.joueur', id ?? '')
            localStorage.setItem('sj.pseudo', nom ?? '')
          },
          [uuid, pseudo],
        )
        await brancherFauxBack(contexte, back, tempsReel)
        const onglet = await contexte.newPage()
        await onglet.goto('/salle/K7M2QX')
        const photoDe = (nom: string) =>
          onglet.screenshot({ path: `captures/jeu-${nom}-${taille.nom}-${theme}.png` })
        return { contexte, onglet, photoDe }
      }
      const titre = (p: typeof page, nom: string | RegExp) =>
        p.getByRole('heading', { level: 1, name: nom })

      const joueurTom = await autre(tom, 'Tom')
      await page.goto('/salle/K7M2QX')
      await page.getByRole('button', { name: 'Lancer Dessine des mots' }).click()
      const partieId = back.salles.get('K7M2QX')!.partie!.id

      // Choix : Lea voit trois mots, Tom attend
      await expect(titre(page, 'Choisis un mot à dessiner.')).toBeVisible()
      await expect(titre(joueurTom.onglet, 'Léa choisit un mot…')).toBeVisible()
      await photo('choix-dessinateur')
      await joueurTom.photoDe('choix-attente')

      // Dessin : Lea trace, Tom cherche
      await page.getByRole('button', { name: 'jet-ski' }).click()
      await expect(titre(page, 'Dessine : jet-ski')).toBeVisible()
      await expect(titre(joueurTom.onglet, 'Trouve le mot.')).toBeVisible()
      const boite = await page.locator('canvas').boundingBox()
      expect(boite).not.toBeNull()
      const zone = boite ?? { x: 0, y: 0, width: 0, height: 0 }
      await page.mouse.move(zone.x + zone.width * 0.15, zone.y + zone.height * 0.7)
      await page.mouse.down()
      await page.mouse.move(zone.x + zone.width * 0.5, zone.y + zone.height * 0.25, { steps: 10 })
      await page.mouse.move(zone.x + zone.width * 0.85, zone.y + zone.height * 0.7, { steps: 10 })
      await page.mouse.up()
      await joueurTom.onglet.getByLabel('Ta proposition').fill('bateau')
      await joueurTom.onglet.getByRole('button', { name: 'Proposer' }).click()
      await expect(
        joueurTom.onglet.getByRole('list', { name: 'Tes propositions' }).getByText('Pas ça'),
      ).toBeVisible()
      await photo('dessin-dessinateur')
      await joueurTom.photoDe('dessin-devineur')

      // Zoe arrive en retard : elle regarde, sans champ
      const zoe = back.ajouterMembre('K7M2QX', 'Zoé')
      const joueurZoe = await autre(zoe, 'Zoé')
      await expect(titre(joueurZoe.onglet, 'Tu regardes la partie.')).toBeVisible()
      await joueurZoe.photoDe('dessin-spectateur')

      // Tom trouve : il attend les autres, Lea le voit
      await joueurTom.onglet.getByLabel('Ta proposition').fill('jet ski')
      await joueurTom.onglet.getByRole('button', { name: 'Proposer' }).click()
      await expect(
        joueurTom.onglet.getByText('Tu as trouvé le mot. Attends les autres.'),
      ).toBeVisible()
      await expect(
        page.getByRole('list', { name: 'Joueurs de la partie' }).getByText('a trouvé'),
      ).toBeVisible()
      await photo('a-trouve-dessinateur')
      await joueurTom.photoDe('a-trouve-devineur')

      // Revelation : le mot et les points
      tempsReel.avancerPartie(partieId)
      await expect(titre(page, 'C’était : jet-ski')).toBeVisible()
      await expect(titre(joueurTom.onglet, 'C’était : jet-ski')).toBeVisible()
      await photo('revelation')
      await joueurTom.photoDe('revelation-devineur')

      // La fin : le classement, puis la salle libre
      for (let i = 0; i < 4; i++) tempsReel.avancerPartie(partieId)
      await expect(titre(page, 'La partie est finie.')).toBeVisible()
      await expect(titre(joueurTom.onglet, 'La partie est finie.')).toBeVisible()
      await joueurTom.photoDe('fin-attente')
      tempsReel.terminerPartie(partieId)
      await expect(page.getByRole('button', { name: 'Rejouer' })).toBeVisible()
      await photo('fin-hote')
      await expect(joueurTom.onglet.getByText('L’hôte peut relancer une partie.')).toBeVisible()
      await joueurTom.photoDe('fin-invite')
      await joueurZoe.contexte.close()
      await joueurTom.contexte.close()
    })
  }
}
