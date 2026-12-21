import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { FauxBack } from '../tests/faux-back'
import { FauxTempsReel } from '../tests/faux-temps-reel'
import { verifierAccessibilite, verifierSansDebordement } from './aides'
import { brancherFauxBack } from './faux-back'

// La salle en direct, dans un vrai navigateur : le WebSocket de la page est repondu par un faux serveur temps reel
// (`routeWebSocket`), partage entre deux joueurs (deux navigateurs, deux contextes) et branche sur le meme faux back que le REST.
// Une chose arrive « en direct » quand elle se voit AVANT la lecture reguliere de 3 secondes : on n'attend donc jamais plus de 2 s.
const CODE = 'K7M2QX'
const VITE = { timeout: 2000 }
const BANDEAU = 'On te reconnecte…'

/** Un joueur deja dans la salle : son uuid (factice) est pose dans le stockage avant chaque chargement de page. */
async function joueurDansLaSalle(
  contexte: BrowserContext,
  back: FauxBack,
  pseudo: string,
): Promise<string> {
  const id = back.ajouterMembre(CODE, pseudo)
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

/** Un second navigateur, sur le meme faux back et le meme faux serveur temps reel. */
async function autreNavigateur(
  browser: Browser,
  baseURL: string | undefined,
  back: FauxBack,
  serveur: FauxTempsReel,
) {
  const contexte = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    viewport: { width: 412, height: 915 },
  })
  const resultat = await brancherFauxBack(contexte, back, serveur)
  return { contexte, page: await contexte.newPage(), ...resultat }
}

const liste = (page: Page) => page.getByRole('list', { name: 'Joueurs dans la salle' })
const ligne = (page: Page, pseudo: string) =>
  liste(page).getByRole('listitem').filter({ hasText: pseudo })

test("deux joueurs : l'arrivee, le renommage et le depart se voient en direct, sans relire la salle", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  await joueurDansLaSalle(context, back, 'Léa')
  const { requetes, tempsReel } = await brancherFauxBack(context, back)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(`/salle/${CODE}`)
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()
  await expect(page.getByText(BANDEAU)).toBeHidden()

  // Tom arrive depuis son telephone : Lea le voit tout de suite, et l'ecran le dit
  const tom = await autreNavigateur(browser, baseURL, back, tempsReel)
  await tom.page.goto(`/salle/${CODE}`)
  await tom.page.getByLabel('Ton pseudo').fill('Tom')
  await tom.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
  await expect(tom.page.getByText('2 joueurs sur 8')).toBeVisible()
  await expect(page.getByText('2 joueurs sur 8')).toBeVisible(VITE)
  await expect(liste(page)).toContainText('Tom')
  await expect(page.getByText('Tom a rejoint la salle.')).toBeVisible()
  // Il est connecte : « en ligne », pas « hors ligne » ; elle-meme n'a pas de pastille
  await expect(ligne(page, 'Tom')).not.toContainText('Hors ligne')
  await expect(ligne(page, 'Tom').getByText('En ligne')).toBeAttached()
  await expect(ligne(page, 'Léa')).not.toContainText('Hors ligne')
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  // Tom change de pseudo : Lea le voit, a la meme place
  await tom.page.getByRole('button', { name: /Tom.*Changer de pseudo/ }).click()
  const dialogue = tom.page.getByRole('dialog', { name: 'Changer de pseudo' })
  await dialogue.getByLabel('Ton pseudo').fill('Thomas')
  await dialogue.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialogue).toBeHidden()
  await expect(liste(page).locator('bdi')).toHaveText(['Léa', 'Thomas'], VITE)
  await expect(page.getByText('Tom s’appelle maintenant Thomas.')).toBeVisible()

  // Son telephone se met en veille : il reste dans la salle, mais « hors ligne »
  await tom.contexte.close()
  await expect(ligne(page, 'Thomas')).toContainText('Hors ligne', VITE)
  await expect(liste(page)).toContainText('Thomas')
  await verifierAccessibilite(page)

  // Pendant tout cela, la salle n'a jamais ete relue (lecture reguliere arretee) et un ticket par connexion a suffi
  expect(
    requetes.filter((r) => r.chemin === `/api/v1/salles/${CODE}` && r.methode === 'GET'),
  ).toEqual([])
})

test('une coupure : le bandeau, la liste gardee, puis la reprise avec ce qui a manque (pas de nouvel instantane)', async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  await joueurDansLaSalle(context, back, 'Léa')
  back.ajouterMembre(CODE, 'Tom')
  const { tempsReel, tickets } = await brancherFauxBack(context, back)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(`/salle/${CODE}`)
  await expect(page.getByText('2 joueurs sur 8')).toBeVisible()
  await expect(ligne(page, 'Tom')).toContainText('Hors ligne')
  expect(tickets()).toBe(1)

  // Le serveur est injoignable un moment : le bandeau se montre, la liste reste, les pastilles s'effacent
  tempsReel.injoignable = true
  tempsReel.couperToutes()
  await expect(page.getByText(BANDEAU)).toBeVisible()
  await expect(liste(page)).toContainText('Tom')
  await expect(page.getByText('Hors ligne')).toHaveCount(0)
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  // Pendant ce temps, Max arrive ; le reseau revient : la reprise le rapporte, le bandeau part
  back.ajouterMembre(CODE, 'Max')
  tempsReel.injoignable = false
  await expect(page.getByText(BANDEAU)).toBeHidden({ timeout: 15_000 })
  await expect(liste(page)).toContainText('Max')
  await expect(page.getByText('3 joueurs sur 8')).toBeVisible()
  expect(tickets()).toBeGreaterThanOrEqual(2)
  // La reprise a rejoue ce qui manquait : jamais un instantane complet
  expect(tempsReel.envoyes.filter((m) => m.type === 'room.snapshot')).toEqual([])
  const joins = tempsReel.recus.filter((m) => m.type === 'room.join')
  expect(joins.length).toBeGreaterThanOrEqual(2)
  expect(joins.every((m) => typeof (m.message.payload as { seq?: unknown }).seq === 'number')).toBe(
    true,
  )
})

test("la partie lancee par l'hote : tout le monde passe a l'ecran de jeu, avec un retour a la salle", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  const lea = await joueurDansLaSalle(context, back, 'Léa')
  const { tempsReel } = await brancherFauxBack(context, back)
  await page.goto(`/salle/${CODE}`)
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()

  const contexteTom = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    locale: 'fr-FR',
    viewport: { width: 412, height: 915 },
  })
  const tomId = back.ajouterMembre(CODE, 'Tom')
  await contexteTom.addInitScript(
    ([uuid, nom]) => {
      localStorage.setItem('sj.joueur', uuid ?? '')
      localStorage.setItem('sj.pseudo', nom ?? '')
    },
    [tomId, 'Tom'],
  )
  await brancherFauxBack(contexteTom, back, tempsReel)
  const pageTom = await contexteTom.newPage()
  await pageTom.goto(`/salle/${CODE}`)
  await expect(pageTom.getByText('2 joueurs sur 8')).toBeVisible()

  // L'hote lance (cet ecran-ci n'a pas encore de bouton : on appelle le back comme le ferait le jeu)
  const reponse = back.traiter({
    methode: 'POST',
    chemin: `/api/v1/salles/${CODE}/parties`,
    authorization: `Bearer ${lea}`,
    corps: { jeu: 'dessine-des-mots' },
  })
  expect(reponse.statut).toBe(201)
  for (const p of [page, pageTom])
    await expect(p).toHaveURL(new RegExp(`/salle/${CODE}/jeu$`), VITE)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Choisis un mot à dessiner.' }),
  ).toBeVisible()
  await expect(
    pageTom.getByRole('heading', { level: 1, name: 'Léa choisit un mot…' }),
  ).toBeVisible()
  await verifierAccessibilite(pageTom)

  // Le retour a la salle : on y est, la partie est toujours la, et rien ne renvoie au jeu tout seul
  await pageTom.getByRole('button', { name: 'Retour à la salle' }).click()
  await expect(pageTom).toHaveURL(new RegExp(`/salle/${CODE}$`))
  await expect(pageTom.getByText('2 joueurs sur 8')).toBeVisible()
  // Le direct est la (Lea est « en ligne » pour Tom) et rien ne l'a renvoye au jeu
  await expect(ligne(pageTom, 'Léa').getByText('En ligne')).toBeAttached()
  await expect(pageTom).toHaveURL(new RegExp(`/salle/${CODE}$`))
  await contexteTom.close()
})

test('trop d’onglets ouverts : le dit simplement, et « Réessayer » reprend le direct', async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  await joueurDansLaSalle(context, back, 'Léa')
  back.ajouterMembre(CODE, 'Tom')
  const { tempsReel } = await brancherFauxBack(context, back)
  tempsReel.fermerProchainHelloAvec = 4003
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(`/salle/${CODE}`)

  await expect(
    page.getByText('Tu as trop d’onglets ouverts. Ferme les autres, puis réessaie.'),
  ).toBeVisible()
  await expect(page.getByText(BANDEAU)).toBeHidden()
  // La salle reste visible et lue (en repli) : rien n'est cache
  await expect(liste(page)).toContainText('Tom')
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  await page.getByRole('button', { name: 'Réessayer' }).click()
  await expect(page.getByText('Tu as trop d’onglets ouverts.')).toBeHidden()
  await expect(ligne(page, 'Tom')).toContainText('Hors ligne')
})

test("les secrets ne passent jamais par l'adresse du WebSocket ni par ses messages", async ({
  page,
  context,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  const lea = await joueurDansLaSalle(context, back, 'Léa')
  const { tempsReel } = await brancherFauxBack(context, back)
  await page.goto(`/salle/${CODE}`)
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()
  await expect.poll(() => tempsReel.recus.some((m) => m.type === 'room.join')).toBe(true)

  // Une adresse sans parametre, ni uuid ni ticket ; le ticket est dans le premier message, jamais l'uuid
  const adresses = tempsReel.adresses
  expect(adresses).toHaveLength(1)
  expect(new URL(adresses[0] ?? '').pathname).toBe('/ws')
  expect(new URL(adresses[0] ?? '').search).toBe('')
  expect(adresses[0]).not.toContain(lea)
  expect(JSON.stringify(tempsReel.recus)).not.toContain(lea)
  expect(tempsReel.recus[0]?.type).toBe('hello')
  // Le ticket, a usage unique, n'est pas garde par la page
  const stockage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
  expect(stockage).not.toMatch(/tk\d{6}A+/)
})
