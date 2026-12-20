import { expect, test, type Page } from '@playwright/test'

import { brancherFauxBack } from './faux-back'
import { verifierAccessibilite, verifierSansDebordement } from './aides'

async function choisirPseudo(page: Page, pseudo: string) {
  await page.getByLabel('Ton pseudo').fill(pseudo)
  await page.getByRole('button', { name: 'Continuer' }).click()
}

test('premier passage puis rafraichissement : le joueur est retrouve sans rien retaper', async ({
  page,
  context,
}) => {
  // Given un navigateur vierge et un faux back
  const { requetes } = await brancherFauxBack(context)

  // When il ouvre le site et choisit son pseudo (un seul geste)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' })).toBeVisible()
  expect(requetes).toEqual([])
  await choisirPseudo(page, 'Léa')
  await expect(page.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()

  // And il rafraichit la page
  await page.reload()

  // Then il est reconnu : aucun ecran de pseudo, un seul GET /moi, et seul /moi porte l'Authorization
  await expect(page.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()
  expect(requetes).toEqual([
    { methode: 'POST', chemin: '/api/v1/joueurs', avecAutorisation: false },
    { methode: 'GET', chemin: '/api/v1/moi', avecAutorisation: true },
  ])
})

test("un uuid que le back ne reconnait plus ramene au pseudo, pre-rempli, et l'efface", async ({
  page,
  context,
}) => {
  const { back } = await brancherFauxBack(context)
  await page.goto('/')
  await choisirPseudo(page, 'Léa')
  await expect(page.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()
  // Le joueur a expire cote back (plus de 8 h) : on le fait oublier, puis on revient.
  back.joueurs.clear()
  await page.reload()

  await expect(page.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' })).toBeVisible()
  await expect(page.getByText('On ne te reconnaît plus.')).toBeVisible()
  await expect(page.getByLabel('Ton pseudo')).toHaveValue('Léa')
  expect(await page.evaluate(() => localStorage.getItem('sj.joueur'))).toBeNull()

  // Un geste : valider (le pseudo est deja ecrit)
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()
})

test("l'uuid reste dans localStorage et nulle part ailleurs : ni cookie, ni adresse, ni page, ni console", async ({
  page,
  context,
}) => {
  const adresses: string[] = []
  const sorties: string[] = []
  page.on('framenavigated', (cadre) => adresses.push(cadre.url()))
  page.on('request', (requete) => adresses.push(requete.url()))
  page.on('console', (message) => sorties.push(message.text()))
  page.on('pageerror', (erreur) => sorties.push(erreur.message))
  await brancherFauxBack(context)

  await page.goto('/')
  await choisirPseudo(page, 'Léa')
  await expect(page.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()

  const etat = await page.evaluate(async () => ({
    cles: Object.keys(localStorage).sort(),
    uuid: localStorage.getItem('sj.joueur') ?? '',
    session: JSON.stringify({ ...sessionStorage }),
    clesSession: Object.keys(sessionStorage),
    bases: (await indexedDB.databases()).length,
    html: document.documentElement.outerHTML,
    texte: document.body.innerText,
  }))
  expect(etat.cles).toEqual(['sj.joueur', 'sj.pseudo'])
  expect(etat.uuid).toMatch(/^[0-9a-f-]{36}$/)
  // Le routeur garde la position de defilement ; rien d'autre, et surtout pas l'uuid.
  expect(etat.clesSession.filter((cle) => cle !== 'vue-router:scroll')).toEqual([])
  expect(etat.session).not.toContain(etat.uuid)
  expect(etat.bases).toBe(0)
  expect(await context.cookies()).toEqual([])
  expect(etat.html).not.toContain(etat.uuid)
  expect(etat.texte).not.toContain(etat.uuid)
  expect(adresses.join('\n')).not.toContain(etat.uuid)
  expect(sorties.join('\n')).not.toContain(etat.uuid)
})

test('le pseudo est accessible dans les deux themes, tient dans 360 px et son bouton se voit sans defiler', async ({
  page,
  context,
}) => {
  await brancherFauxBack(context)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' })).toBeVisible()
  await expect(page.locator('svg')).toBeVisible()

  const bouton = await page.getByRole('button', { name: 'Continuer' }).boundingBox()
  expect(bouton).not.toBeNull()
  expect((bouton?.y ?? 0) + (bouton?.height ?? 0)).toBeLessThanOrEqual(640)
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)
})

test('deux onglets du meme navigateur : le second suit le premier', async ({ context }) => {
  await brancherFauxBack(context)
  const premier = await context.newPage()
  const second = await context.newPage()
  await premier.goto('/')
  await second.goto('/')
  await expect(second.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' })).toBeVisible()

  // Le joueur choisit son pseudo dans le premier onglet
  await choisirPseudo(premier, 'Léa')
  await expect(premier.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()

  // Le second onglet n'a rien touche et montre deja le meme joueur
  await expect(second.getByRole('heading', { level: 1, name: 'Salut Léa' })).toBeVisible()
})

test("un pseudo piege s'affiche en texte @webkit", async ({ page, context }) => {
  await brancherFauxBack(context)
  await page.goto('/')
  await choisirPseudo(page, '<b>x</b>')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Salut <b>x</b>')
  await expect(page.locator('h1 b')).toHaveCount(0)
})
