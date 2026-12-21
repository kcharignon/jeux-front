import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { HAUTEUR, LARGEUR } from '../src/fonctionnalites/dessin'
import { FauxBack } from '../tests/faux-back'
import { FauxTempsReel } from '../tests/faux-temps-reel'
import { verifierAccessibilite, verifierSansDebordement } from './aides'
import { brancherFauxBack } from './faux-back'

// « Dessine des mots » dans de vrais navigateurs : Lea (l'hote, elle dessine en premier) et Tom jouent chacun dans leur contexte,
// sur le meme faux back et le meme faux serveur temps reel (et son faux moteur de jeu). Telephone : 360 x 640, le plus petit ecran
// qu'on soutient. Le temps n'avance que quand le test le demande (`avancer`) : pas de test qui attend vraiment 30 secondes.
const CODE = 'K7M2QX'
const MOT = 'jet-ski'
const VITE = { timeout: 3000 }
const ADRESSE_JEU = new RegExp(`/salle/${CODE}/jeu$`)

async function seConnecter(contexte: BrowserContext, id: string, pseudo: string) {
  await contexte.addInitScript(
    ([uuid, nom]) => {
      if (!localStorage.getItem('sj.joueur')) {
        localStorage.setItem('sj.joueur', uuid ?? '')
        localStorage.setItem('sj.pseudo', nom ?? '')
      }
    },
    [id, pseudo],
  )
}

interface Joueur {
  contexte: BrowserContext
  page: Page
  /** L'uuid factice du joueur (jamais un vrai) : sert a relire ce que le faux serveur lui a envoye. */
  uuid: string
  /** Tout ce que la page a ecrit dans sa console. */
  console: string[]
}

async function ouvrir(
  browser: Browser,
  baseURL: string | undefined,
  back: FauxBack,
  serveur: FauxTempsReel,
  pseudo: string,
  taille = { width: 360, height: 640 },
): Promise<Joueur> {
  const contexte = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    locale: 'fr-FR',
    viewport: taille,
  })
  const uuid = back.ajouterMembre(CODE, pseudo)
  await seConnecter(contexte, uuid, pseudo)
  await brancherFauxBack(contexte, back, serveur)
  const page = await contexte.newPage()
  const journal: string[] = []
  page.on('console', (message) => journal.push(message.text()))
  await page.goto(`/salle/${CODE}`)
  return { contexte, page, uuid, console: journal }
}

/** Lea et Tom sont dans la salle, Lea a lance la partie : Lea choisit son mot, Tom attend. */
async function partieLancee(browser: Browser, baseURL: string | undefined) {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  const serveur = new FauxTempsReel(back)
  const lea = await ouvrir(browser, baseURL, back, serveur, 'Léa')
  const tom = await ouvrir(browser, baseURL, back, serveur, 'Tom')
  await expect(lea.page.getByText('2 joueurs sur 8')).toBeVisible()
  await lea.page.getByRole('button', { name: 'Lancer Dessine des mots' }).click()
  await expect(lea.page).toHaveURL(ADRESSE_JEU, VITE)
  await expect(tom.page).toHaveURL(ADRESSE_JEU, VITE)
  const partieId = () => back.salles.get(CODE)!.partie!.id
  /** Le serveur passe a la phase suivante (le temps est ecoule, ou tous ont trouve). */
  const avancer = () => serveur.avancerPartie(partieId())
  return { back, serveur, lea, tom, partieId, avancer }
}

const titre = (page: Page, nom: string | RegExp) =>
  page.getByRole('heading', { level: 1, name: nom })

/** Le nombre de cases du canevas qui ne sont pas du fond : « il y a un dessin ». */
async function casesColorees(page: Page): Promise<number> {
  return page.locator('canvas').evaluate((canevas) => {
    const donnees = (canevas as HTMLCanvasElement)
      .getContext('2d')!
      .getImageData(0, 0, 320, 240).data
    const fond = `${donnees[0]},${donnees[1]},${donnees[2]}`
    let n = 0
    for (let i = 0; i < donnees.length; i += 4)
      if (`${donnees[i]},${donnees[i + 1]},${donnees[i + 2]}` !== fond) n++
    return n
  })
}

/** Un trait de la souris d'une case a l'autre de la grille. */
async function tracer(page: Page, de: [number, number], vers: [number, number]) {
  const boite = await page.locator('canvas').boundingBox()
  if (boite === null) throw new Error('le canevas n’est pas affiche')
  const ecran = ([x, y]: [number, number]) => ({
    x: boite.x + ((x + 0.5) * boite.width) / LARGEUR,
    y: boite.y + ((y + 0.5) * boite.height) / HAUTEUR,
  })
  const a = ecran(de)
  const b = ecran(vers)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 10 })
  await page.mouse.up()
}

/** Ce qu'un joueur a recu du serveur, en texte : sert a y chercher ce qu'il ne doit pas savoir. */
const recu = (serveur: FauxTempsReel, joueur: Joueur) =>
  JSON.stringify(serveur.recuPar.get(joueur.uuid) ?? [])
const normal = (texte: string) => texte.toLowerCase().replace(/[-\s]/g, '')
/** Le texte parle-t-il du mot ? (un booleen : un echec n'imprime pas toute la page) */
const parleDuMot = (texte: string) => normal(texte).includes(normal(MOT))

test('un tour entier a deux navigateurs : choisir, dessiner, deviner, reveler', async ({
  browser,
  baseURL,
}) => {
  const { serveur, lea, tom, avancer, partieId } = await partieLancee(browser, baseURL)

  // Choix : Lea voit trois mots, Tom attend
  await expect(titre(lea.page, 'Choisis un mot à dessiner.')).toBeVisible(VITE)
  await expect(titre(tom.page, 'Léa choisit un mot…')).toBeVisible(VITE)
  await expect(lea.page.getByRole('button', { name: MOT })).toBeVisible()
  await expect(lea.page.getByRole('button', { name: 'abricot' })).toBeVisible()
  await expect(lea.page.getByRole('button', { name: 'dauphin' })).toBeVisible()
  await expect(tom.page.getByRole('button', { name: MOT })).toHaveCount(0)
  await expect(lea.page.getByRole('timer')).toContainText('15 s')
  for (const joueur of [lea, tom]) {
    await verifierSansDebordement(joueur.page)
    await verifierAccessibilite(joueur.page)
  }
  // Un seul bouton a toucher n'est pas un piege : les trois mots restent visibles sans defiler
  await expect(lea.page.getByRole('button', { name: 'dauphin' })).toBeInViewport({ ratio: 1 })

  // Dessin : Lea dessine, Tom regarde et cherche
  await lea.page.getByRole('button', { name: MOT }).click()
  await expect(titre(lea.page, `Dessine : ${MOT}`)).toBeVisible(VITE)
  await expect(titre(tom.page, 'Trouve le mot.')).toBeVisible(VITE)
  await expect(tom.page.getByText('Le mot a 6 lettres.')).toBeAttached()
  await expect(tom.page.getByText('_ _ _ - _ _ _')).toBeVisible()
  await expect(tom.page.getByLabel('Ta proposition')).toBeVisible()
  await expect(lea.page.getByLabel('Ta proposition')).toHaveCount(0)
  await expect(lea.page.getByRole('group', { name: 'Outils de dessin' })).toBeVisible()
  await expect(tom.page.getByRole('group', { name: 'Outils de dessin' })).toHaveCount(0)

  expect(await casesColorees(tom.page)).toBe(0)
  await tracer(lea.page, [40, 60], [250, 180])
  // Le trait de Lea arrive chez Tom, en direct
  await expect.poll(() => casesColorees(tom.page), VITE).toBeGreaterThan(50)
  expect(await casesColorees(lea.page)).toBeGreaterThan(50)

  // Tom propose : faux, puis juste (casse, espace et accents indifferents)
  const proposition = tom.page.getByLabel('Ta proposition')
  await proposition.fill('bateau')
  await tom.page.getByRole('button', { name: 'Proposer' }).click()
  await expect(
    tom.page.getByRole('list', { name: 'Tes propositions' }).getByText('Pas ça'),
  ).toBeVisible(VITE)
  await expect(proposition).toHaveValue('')
  await expect(proposition).toBeFocused()

  // Le mot est reste secret pour Tom jusqu'ici : ni dans l'ecran, ni dans ce qu'il a recu, ni dans sa console
  // (avant qu'il le trouve : ses propres propositions sont a lui)
  expect(parleDuMot(await tom.page.content())).toBe(false)
  expect(parleDuMot(recu(serveur, tom))).toBe(false)
  expect(parleDuMot(tom.console.join('\n'))).toBe(false)
  expect(parleDuMot(recu(serveur, lea))).toBe(true) // (Lea, elle, le connait)

  await proposition.fill('JET SKI')
  await proposition.press('Enter')
  await expect(tom.page.getByText('Tu as trouvé le mot. Attends les autres.')).toBeVisible(VITE)
  await expect(tom.page.getByLabel('Ta proposition')).toHaveCount(0)
  // Lea voit que Tom a trouve, sans qu'on lui dise quoi
  await expect(
    lea.page.getByRole('list', { name: 'Joueurs de la partie' }).getByText('a trouvé'),
  ).toBeVisible(VITE)
  await expect(tom.page.getByRole('timer')).toContainText(/\d+ s/)

  for (const joueur of [lea, tom]) {
    await verifierSansDebordement(joueur.page)
    await verifierAccessibilite(joueur.page)
  }

  // Revelation : le mot et les points pour tous
  avancer()
  for (const joueur of [lea, tom]) {
    await expect(titre(joueur.page, `C’était : ${MOT}`)).toBeVisible(VITE)
    await expect(joueur.page.getByRole('list', { name: 'Points de ce dessin' })).toBeVisible()
    await verifierSansDebordement(joueur.page)
    await verifierAccessibilite(joueur.page)
  }
  expect(parleDuMot(recu(serveur, tom))).toBe(true)

  // Dessin suivant : c'est a Tom
  avancer()
  await expect(titre(tom.page, 'Choisis un mot à dessiner.')).toBeVisible(VITE)
  await expect(titre(lea.page, 'Tom choisit un mot…')).toBeVisible(VITE)
  await expect(lea.page.getByText('Dessin 2 sur 2')).toBeVisible()
  // La feuille est vierge
  await expect(tom.page.getByRole('button', { name: 'guitare' })).toBeVisible()

  // Jusqu'a la fin : classement pour tous, puis la salle est libre
  avancer()
  avancer()
  avancer()
  for (const joueur of [lea, tom]) {
    await expect(titre(joueur.page, 'La partie est finie.')).toBeVisible(VITE)
    await expect(
      joueur.page.getByRole('list', { name: 'Classement' }).getByRole('listitem'),
    ).toHaveCount(2)
    await verifierSansDebordement(joueur.page)
    await verifierAccessibilite(joueur.page)
  }
  serveur.terminerPartie(partieId())
  await expect(lea.page.getByRole('button', { name: 'Rejouer' })).toBeInViewport({ ratio: 1 })
  await expect(tom.page.getByText('L’hôte peut relancer une partie.')).toBeVisible(VITE)
  await expect(tom.page.getByRole('list', { name: 'Classement' })).toBeVisible()
  await lea.contexte.close()
  await tom.contexte.close()
})

test('un devineur voit son champ et son bouton meme quand le clavier mange l’ecran (360 x 360)', async ({
  browser,
  baseURL,
}) => {
  // Un vrai clavier n'existe pas dans un navigateur sans ecran : on le simule par la hauteur qu'il laisse (360 x 360 environ)
  const { serveur, lea, tom } = await partieLancee(browser, baseURL)
  await lea.page.getByRole('button', { name: MOT }).click()
  await expect(titre(tom.page, 'Trouve le mot.')).toBeVisible(VITE)
  await tom.page.setViewportSize({ width: 360, height: 360 })
  const champ = tom.page.getByLabel('Ta proposition')
  await champ.focus()
  await expect(champ).toBeInViewport({ ratio: 1 })
  await expect(tom.page.getByRole('button', { name: 'Proposer' })).toBeInViewport({ ratio: 1 })
  // Le dessin se serre mais reste la
  await expect(tom.page.locator('canvas')).toBeVisible()
  await verifierSansDebordement(tom.page)
  expect(parleDuMot(recu(serveur, tom))).toBe(false)
  await lea.contexte.close()
  await tom.contexte.close()
})

test('un invite qui arrive en retard regarde, sans champ, et ne sait pas le mot', async ({
  browser,
  baseURL,
}) => {
  const { back, serveur, lea, tom } = await partieLancee(browser, baseURL)
  await lea.page.getByRole('button', { name: MOT }).click()
  await expect(titre(tom.page, 'Trouve le mot.')).toBeVisible(VITE)
  await tracer(lea.page, [40, 60], [250, 180])

  const zoe = await ouvrir(browser, baseURL, back, serveur, 'Zoé')
  await expect(zoe.page).toHaveURL(ADRESSE_JEU, VITE)
  await expect(titre(zoe.page, 'Tu regardes la partie.')).toBeVisible(VITE)
  await expect(zoe.page.getByLabel('Ta proposition')).toHaveCount(0)
  await expect(zoe.page.getByText('_ _ _ - _ _ _')).toBeVisible()
  // Elle voit le dessin deja fait
  await expect.poll(() => casesColorees(zoe.page), VITE).toBeGreaterThan(50)
  expect(parleDuMot(await zoe.page.content())).toBe(false)
  expect(parleDuMot(recu(serveur, zoe))).toBe(false)
  await verifierSansDebordement(zoe.page)
  await verifierAccessibilite(zoe.page)
  await zoe.contexte.close()
  await lea.contexte.close()
  await tom.contexte.close()
})

test('recharger la page ou perdre la ligne en pleine partie : l’ecran se remet tout seul', async ({
  browser,
  baseURL,
}) => {
  const { serveur, lea, tom } = await partieLancee(browser, baseURL)
  await lea.page.getByRole('button', { name: MOT }).click()
  await expect(titre(tom.page, 'Trouve le mot.')).toBeVisible(VITE)
  await tracer(lea.page, [40, 60], [250, 180])
  await expect.poll(() => casesColorees(tom.page), VITE).toBeGreaterThan(50)
  await tom.page.getByLabel('Ta proposition').fill('bateau')
  await tom.page.getByRole('button', { name: 'Proposer' }).click()
  await expect(tom.page.getByRole('list', { name: 'Tes propositions' })).toBeVisible(VITE)

  // La ligne se coupe, puis revient : rien a faire, le dessin et les propositions sont la
  serveur.couperToutes()
  await expect(tom.page.getByRole('list', { name: 'Tes propositions' })).toBeVisible()
  await expect(titre(tom.page, 'Trouve le mot.')).toBeVisible(VITE)
  await expect.poll(() => casesColorees(tom.page), { timeout: 8000 }).toBeGreaterThan(50)

  // Page rechargee : meme ecran, avec ses propositions
  await tom.page.reload()
  await expect(tom.page).toHaveURL(ADRESSE_JEU, VITE)
  await expect(titre(tom.page, 'Trouve le mot.')).toBeVisible(VITE)
  await expect(
    tom.page.getByRole('list', { name: 'Tes propositions' }).getByText('bateau'),
  ).toBeVisible(VITE)
  await expect.poll(() => casesColorees(tom.page), VITE).toBeGreaterThan(50)
  await lea.contexte.close()
  await tom.contexte.close()
})

test('le compte a rebours suit l’heure du serveur, meme si le telephone est en avance d’une heure', async ({
  browser,
  baseURL,
}) => {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  const serveur = new FauxTempsReel(back)
  // Le serveur est une heure en avance sur le telephone
  serveur.decalageHorlogeMs = 3_600_000
  const lea = await ouvrir(browser, baseURL, back, serveur, 'Léa')
  const tom = await ouvrir(browser, baseURL, back, serveur, 'Tom')
  await lea.page.getByRole('button', { name: 'Lancer Dessine des mots' }).click()
  await expect(titre(tom.page, 'Léa choisit un mot…')).toBeVisible(VITE)
  const secondes = async () => {
    const texte = (await tom.page.getByRole('timer').textContent()) ?? ''
    return Number(/(\d+)\s*s/.exec(texte)?.[1])
  }
  expect(await secondes()).toBeLessThanOrEqual(15)
  expect(await secondes()).toBeGreaterThan(10)
  await lea.contexte.close()
  await tom.contexte.close()
})
