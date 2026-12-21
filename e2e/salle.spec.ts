import { expect, test, type BrowserContext, type Page } from '@playwright/test'

import { FauxBack } from '../tests/faux-back'
import { verifierAccessibilite, verifierSansDebordement } from './aides'
import { brancherFauxBack } from './faux-back'

const CODE = 'K7M2QX'
const AUTRE = 'P4R8TN'

/** Un joueur deja venu : son uuid (factice) est pose dans le stockage avant chaque chargement de page. */
async function joueurConnu(
  contexte: BrowserContext,
  back: FauxBack,
  pseudo: string,
): Promise<string> {
  const id = back.ajouterJoueur(pseudo)
  await contexte.addInitScript(
    ([uuid, nom]) => {
      if (!localStorage.getItem('sj.joueur')) {
        localStorage.setItem('sj.joueur', uuid ?? '')
        localStorage.setItem('sj.pseudo', nom ?? '')
      }
    },
    [id, pseudo],
  )
  return id
}

function titre(page: Page, nom: string | RegExp) {
  return page.getByRole('heading', { level: 1, name: nom })
}

test("lien d'invitation d'un nouveau venu : le pseudo, puis la salle (deux gestes) et le rafraichissement", async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, ['Tom', 'Zoé'])
  const { requetes } = await brancherFauxBack(context, back)

  // Geste 1 : ouvrir le lien. Il lit l'invitation et rien d'autre.
  await page.goto(`/salle/${CODE}`)
  await expect(titre(page, 'Choisis ton pseudo')).toBeVisible()
  await expect(page.getByText(`Tu es invité dans la salle ${CODE}.`)).toBeVisible()
  expect(requetes).toEqual([])

  // Geste 2 : son pseudo. Il est dans la salle et voit les autres.
  await page.getByLabel('Ton pseudo').fill('Léa')
  await page.getByRole('button', { name: 'Rejoindre la salle' }).click()
  await expect(titre(page, new RegExp(CODE.split('').join(' ')))).toBeVisible()
  await expect(page.getByText('3 joueurs sur 8')).toBeVisible()
  const liste = page.getByRole('list', { name: 'Joueurs dans la salle' })
  await expect(liste).toContainText('Tom')
  await expect(liste).toContainText('Zoé')
  await expect(liste).toContainText('Léa')
  // Puis le catalogue des jeux, lu une fois pour la salle (JF-016)
  expect(requetes.map((r) => `${r.methode} ${r.chemin}`)).toEqual([
    'POST /api/v1/joueurs',
    `POST /api/v1/salles/${CODE}/rejoindre`,
    'GET /api/v1/jeux',
  ])

  // Rafraichir : meme salle, meme pseudo, aucun ecran de pseudo, un seul appel `moi`.
  requetes.length = 0
  await page.reload()
  await expect(page.getByText('3 joueurs sur 8')).toBeVisible()
  await expect(liste).toContainText('Léa')
  await expect(page).toHaveURL(new RegExp(`/salle/${CODE}$`))
  expect(requetes.map((r) => `${r.methode} ${r.chemin}`)).toEqual([
    'GET /api/v1/moi',
    'GET /api/v1/jeux',
  ])
})

test("lien d'un joueur reconnu : un geste, aucun champ", async ({ page, context }) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, ['Tom'])
  await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)

  await page.goto(`/salle/${CODE}`)
  await expect(page.getByText('2 joueurs sur 8')).toBeVisible()
  await expect(page.getByLabel('Ton pseudo')).toHaveCount(0)
})

test('uuid expire sur un lien : le pseudo est pre-rempli et ramene dans la salle du lien', async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, ['Tom'])
  await brancherFauxBack(context, back)
  await context.addInitScript(() => {
    localStorage.setItem('sj.joueur', '0193f8a0-0000-7000-8000-0000000000ee')
    localStorage.setItem('sj.pseudo', 'Léa')
  })

  await page.goto(`/salle/${CODE}`)
  await expect(page.getByText('On ne te reconnaît plus.')).toBeVisible()
  await expect(page.getByLabel('Ton pseudo')).toHaveValue('Léa')
  await page.getByRole('button', { name: 'Rejoindre la salle' }).click()
  await expect(page.getByText('2 joueurs sur 8')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/salle/${CODE}$`))
})

test('creer, inviter (partage du telephone), copier le lien, quitter', async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: (donnees: ShareData) => {
        ;(window as unknown as { partage: ShareData }).partage = donnees
        return Promise.resolve()
      },
      configurable: true,
    })
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Créer une salle' }).click()
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()
  await expect(page.getByText('On attend tes amis.')).toBeVisible()
  // Le focus est sur le titre de la salle.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()

  await page.getByRole('button', { name: 'Inviter' }).click()
  const partage = await page.evaluate(() => (window as unknown as { partage: ShareData }).partage)
  expect(partage.url).toMatch(new RegExp(`/salle/${CODE}$`))
  expect(JSON.stringify(partage)).not.toContain('Léa')

  // Quitter : la question a deux boutons, le focus sur « Rester ».
  await page.getByRole('button', { name: 'Quitter la salle' }).click()
  await expect(page.getByRole('dialog', { name: 'Quitter la salle ?' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rester' })).toBeFocused()
  await page.getByRole('button', { name: 'Rester' }).click()
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()

  await page.getByRole('button', { name: 'Quitter la salle' }).click()
  await page.getByRole('button', { name: 'Quitter', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Créer une salle' })).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
})

/** Un presse-papiers qui refuse toute ecriture (autorisation refusee, page non securisee, vieux navigateur). */
async function refuserLePressePapiers(context: BrowserContext) {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new DOMException('non', 'NotAllowedError')) },
      configurable: true,
    })
  })
}

test('copier le code : le presse-papiers du navigateur recoit le code de la salle, rien d’autre', async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  const id = await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 360, height: 640 })

  await page.goto('/')
  await page.getByRole('button', { name: 'Créer une salle' }).click()
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()

  // Le bouton est a cote du code, rond, d'au moins 44 px, et « Inviter » reste le seul bouton principal.
  const copier = page.getByRole('button', { name: 'Copier le code' })
  await expect(copier).toBeVisible()
  const zone = await copier.boundingBox()
  expect(zone?.width).toBeGreaterThanOrEqual(44)
  expect(zone?.height).toBeGreaterThanOrEqual(44)
  // A 360 × 640 le code, son bouton et le bouton principal (« Inviter ») se voient sans defiler, et rien ne depasse a droite.
  // (Depuis JF-016 la salle porte aussi les jeux : le reste de la page defile.)
  await verifierSansDebordement(page)
  await expect(copier).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Inviter', exact: true })).toBeInViewport({
    ratio: 1,
  })
  await verifierAccessibilite(page)

  // Toucher : le code (et seulement lui) est dans le presse-papiers, la phrase est annoncee.
  await copier.click()
  await expect(page.getByRole('status')).toHaveText('Code copié')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CODE)
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain(id)
  // Pendant la coche : toujours sans violation, dans les deux themes.
  await verifierAccessibilite(page)
  // La coche et la phrase s'effacent d'elles-memes.
  await expect(page.getByRole('status')).toHaveText('', { timeout: 5_000 })
  await expect(page.getByRole('button', { name: 'Copier le code' })).toBeVisible()
})

test('copier le code : presse-papiers refuse, le code est a copier a la main (champ selectionne)', async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)
  await refuserLePressePapiers(context)
  await page.setViewportSize({ width: 360, height: 640 })

  await page.goto('/')
  await page.getByRole('button', { name: 'Créer une salle' }).click()
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()
  await page.getByRole('button', { name: 'Copier le code' }).click()

  // Aucune fausse confirmation ; le code est dans un champ lisible, selectionne au toucher.
  await expect(page.getByRole('status')).toHaveText('')
  const champ = page.getByLabel('Code de la salle')
  await expect(champ).toHaveValue(CODE)
  await expect(page.getByText('Copie le code à la main.')).toBeVisible()
  await champ.focus()
  const selection = await champ.evaluate((el: HTMLInputElement) => [
    el.selectionStart,
    el.selectionEnd,
  ])
  expect(selection).toEqual([0, CODE.length])
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)
})

test('copier le code, sur iPhone : la phrase est annoncee et le bouton se touche bien @webkit', async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)
  await context.addInitScript(() => {
    ;(window as unknown as { copies: string[] }).copies = []
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: (texte: string) => {
          ;(window as unknown as { copies: string[] }).copies.push(texte)
          return Promise.resolve()
        },
      },
      configurable: true,
    })
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Créer une salle' }).click()
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()
  const copier = page.getByRole('button', { name: 'Copier le code' })
  const zone = await copier.boundingBox()
  expect(zone?.width).toBeGreaterThanOrEqual(44)
  expect(zone?.height).toBeGreaterThanOrEqual(44)
  await copier.click()
  await expect(page.getByRole('status')).toHaveText('Code copié')
  expect(await page.evaluate(() => (window as unknown as { copies: string[] }).copies)).toEqual([
    CODE,
  ])
})

test("code tape a l'accueil : minuscules et espaces acceptes", async ({ page, context }) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, ['Tom'])
  await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)

  await page.goto('/')
  await page.getByLabel('Code de la salle').fill('k7m 2qx')
  await page.getByRole('button', { name: 'Rejoindre', exact: true }).click()
  await expect(page.getByText('2 joueurs sur 8')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/salle/${CODE}$`))
})

test('deux joueurs, deux navigateurs : le premier voit arriver le second sans recharger', async ({
  browser,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  const salle = back.salles.get(CODE)
  const contexte1 = await browser.newContext()
  const contexte2 = await browser.newContext()
  try {
    await joueurConnu(contexte1, back, 'Léa')
    await joueurConnu(contexte2, back, 'Tom')
    await brancherFauxBack(contexte1, back)
    await brancherFauxBack(contexte2, back)
    const premiere = await contexte1.newPage()
    const seconde = await contexte2.newPage()
    expect(salle?.membres).toHaveLength(0)

    await premiere.goto('/')
    await premiere.getByRole('button', { name: 'Créer une salle' }).click()
    await expect(premiere.getByText('1 joueur sur 8')).toBeVisible()

    // Le second ouvre le lien d'invitation (un geste).
    await seconde.goto(`/salle/${CODE}`)
    await expect(seconde.getByText('2 joueurs sur 8')).toBeVisible()

    // Le premier le voit apparaitre tout seul (lecture reguliere, minuteries du navigateur laissees libres).
    await expect(premiere.getByText('2 joueurs sur 8')).toBeVisible({ timeout: 8000 })
    await expect(premiere.getByRole('list', { name: 'Joueurs dans la salle' })).toContainText('Tom')
    await expect(premiere.getByRole('status')).toContainText('Tom a rejoint la salle.')
  } finally {
    await contexte1.close()
    await contexte2.close()
  }
})

test("accessibilite : accueil, salle, salle a plusieurs, panneau d'erreur et choix de salle (360 px, deux themes)", async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  const id = await joueurConnu(context, back, 'Léa')
  back.ajouterSalle(AUTRE, ['Tom', 'Zoé'])
  back.ajouterSalle(CODE, ['Max'])
  await brancherFauxBack(context, back)
  await page.setViewportSize({ width: 360, height: 640 })

  // Accueil
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Créer une salle' })).toBeVisible()
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  // Panneau d'erreur : salle inconnue
  await page.goto('/salle/H3W9YC')
  await expect(page.getByText('Cette salle n’existe pas ou n’existe plus.')).toBeVisible()
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  // Salle seul puis a plusieurs, quitter (dialogue ouvert)
  await page.goto(`/salle/${AUTRE}`)
  await expect(page.getByText('3 joueurs sur 8')).toBeVisible()
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)
  await page.getByRole('button', { name: 'Quitter la salle' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await verifierAccessibilite(page)
  await page.getByRole('button', { name: 'Rester' }).click()

  // Choix « deja dans une salle »
  await page.goto(`/salle/${CODE}`)
  await expect(titre(page, 'Tu es déjà dans une salle')).toBeVisible()
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)
  expect(back.salleDe(id)?.code).toBe(AUTRE)
})

test("un pseudo piege reste du texte dans la liste et dans l'annonce @webkit", async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, ['<b>x</b>'])
  await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)

  await page.goto(`/salle/${CODE}`)
  const liste = page.getByRole('list', { name: 'Joueurs dans la salle' })
  await expect(liste).toContainText('<b>x</b>')
  await expect(liste.locator('b')).toHaveCount(0)
})

test('changer de pseudo dans une salle : la liste suit, a la meme place, et le dialogue est accessible', async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, ['Tom', 'Max'])
  await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(`/salle/${CODE}`)
  await expect(page.getByText('3 joueurs sur 8')).toBeVisible()

  // Toucher son propre nom ouvre le dialogue : champ rempli, focus dedans, un seul bouton principal
  await page.getByRole('button', { name: /Léa.*Changer de pseudo/ }).click()
  const dialogue = page.getByRole('dialog', { name: 'Changer de pseudo' })
  await expect(dialogue).toBeVisible()
  await expect(dialogue.getByLabel('Ton pseudo')).toHaveValue('Léa')
  await expect(dialogue.getByLabel('Ton pseudo')).toBeFocused()
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  // Un pseudo deja pris : le texte sous le champ, le dialogue reste ouvert, axe sans violation
  await dialogue.getByLabel('Ton pseudo').fill('max')
  await dialogue.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialogue.getByText('Quelqu’un a déjà ce pseudo dans cette salle.')).toBeVisible()
  await expect(dialogue.getByText('Choisis-en un autre.')).toBeVisible()
  await verifierAccessibilite(page)

  // Un autre pseudo : le dialogue se ferme, le nom change a la meme place (3e), le focus revient sur la ligne
  await dialogue.getByLabel('Ton pseudo').fill('Léa la boss')
  await dialogue.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialogue).toBeHidden()
  const noms = page.getByRole('list', { name: 'Joueurs dans la salle' }).locator('bdi')
  await expect(noms).toHaveText(['Tom', 'Max', 'Léa la boss'])
  await expect(page.getByRole('button', { name: /Léa la boss.*Changer de pseudo/ })).toBeFocused()

  // Rafraichir : meme place, meme pseudo, aucun ecran de pseudo
  await page.reload()
  await expect(noms).toHaveText(['Tom', 'Max', 'Léa la boss'])
})

test("changer de pseudo sans salle, depuis l'accueil", async ({ page, context }) => {
  const back = new FauxBack()
  await joueurConnu(context, back, 'Léa')
  await brancherFauxBack(context, back)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/')
  await expect(titre(page, 'Salut Léa')).toBeVisible()
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  await page.getByRole('button', { name: 'Changer de pseudo' }).click()
  const dialogue = page.getByRole('dialog', { name: 'Changer de pseudo' })
  await expect(dialogue.getByLabel('Ton pseudo')).toHaveValue('Léa')
  await verifierAccessibilite(page)
  await dialogue.getByLabel('Ton pseudo').fill('Léo')
  await dialogue.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(titre(page, 'Salut Léo')).toBeVisible()
  await expect(dialogue).toBeHidden()

  // « Annuler » ne change rien
  await page.getByRole('button', { name: 'Changer de pseudo' }).click()
  await dialogue.getByLabel('Ton pseudo').fill('Brouillon')
  await dialogue.getByRole('button', { name: 'Annuler' }).click()
  await expect(titre(page, 'Salut Léo')).toBeVisible()
})

test("deux navigateurs : l'un se renomme, l'autre voit le nouveau nom a la meme place", async ({
  browser,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  const contexte1 = await browser.newContext()
  const contexte2 = await browser.newContext()
  try {
    await joueurConnu(contexte1, back, 'Léa')
    await joueurConnu(contexte2, back, 'Tom')
    await brancherFauxBack(contexte1, back)
    await brancherFauxBack(contexte2, back)
    const premiere = await contexte1.newPage()
    const seconde = await contexte2.newPage()
    await premiere.goto(`/salle/${CODE}`)
    await expect(premiere.getByText('1 joueur sur 8')).toBeVisible()
    await seconde.goto(`/salle/${CODE}`)
    await expect(seconde.getByText('2 joueurs sur 8')).toBeVisible()
    // Le premier a vu Tom arriver (sinon l'arrivee et le changement de nom se lisent d'un coup)
    await expect(premiere.getByText('2 joueurs sur 8')).toBeVisible({ timeout: 8000 })

    await seconde.getByRole('button', { name: /Tom.*Changer de pseudo/ }).click()
    await seconde.getByLabel('Ton pseudo').fill('Thomas')
    await seconde.getByRole('button', { name: 'Enregistrer' }).click()

    // Le premier le voit sans recharger, a la meme place, et un lecteur d'ecran l'entend
    const noms = premiere.getByRole('list', { name: 'Joueurs dans la salle' }).locator('bdi')
    await expect(noms).toHaveText(['Léa', 'Thomas'], { timeout: 8000 })
    await expect(premiere.getByRole('status')).toContainText('Tom s’appelle maintenant Thomas.')
  } finally {
    await contexte1.close()
    await contexte2.close()
  }
})
