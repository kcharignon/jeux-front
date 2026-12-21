import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { FauxBack } from '../tests/faux-back'
import type { FauxTempsReel } from '../tests/faux-temps-reel'
import { verifierAccessibilite, verifierSansDebordement } from './aides'
import { brancherFauxBack } from './faux-back'

// Lancer une partie depuis la salle, dans un vrai navigateur (faux back et faux serveur temps reel partages par deux joueurs).
// Lea est l'hote (premiere arrivee) ; Tom la rejoint. Telephone : 360 x 640, le plus petit ecran qu'on soutient.
const CODE = 'K7M2QX'
const VITE = { timeout: 2000 }
const ADRESSE_JEU = new RegExp(`/salle/${CODE}/jeu$`)
const ADRESSE_SALLE = new RegExp(`/salle/${CODE}$`)

/** Pose l'identite factice d'un joueur dans le stockage avant chaque chargement de page. */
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

/** Un autre joueur, dans son propre navigateur, sur le meme faux back et le meme faux serveur temps reel. */
async function autreJoueur(
  browser: Browser,
  baseURL: string | undefined,
  back: FauxBack,
  serveur: FauxTempsReel,
  pseudo: string,
): Promise<{ contexte: BrowserContext; page: Page }> {
  const contexte = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    locale: 'fr-FR',
    viewport: { width: 360, height: 640 },
  })
  await seConnecter(contexte, back.ajouterMembre(CODE, pseudo), pseudo)
  await brancherFauxBack(contexte, back, serveur)
  const page = await contexte.newPage()
  await page.goto(`/salle/${CODE}`)
  return { contexte, page }
}

async function hoteDansLaSalle(context: BrowserContext, page: Page) {
  const back = new FauxBack()
  back.ajouterSalle(CODE, [])
  await seConnecter(context, back.ajouterMembre(CODE, 'Léa'), 'Léa')
  const { tempsReel } = await brancherFauxBack(context, back)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(`/salle/${CODE}`)
  await expect(page.getByText('1 joueur sur 8')).toBeVisible()
  return { back, tempsReel }
}

test("l'hote ne peut pas lancer seul : le bouton est grise, on dit pourquoi, il s'allume a l'arrivee d'un ami", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const { back, tempsReel } = await hoteDansLaSalle(context, page)

  const lancer = page.getByRole('button', { name: 'Lancer Dessine des mots' })
  await expect(lancer).toBeDisabled()
  await expect(page.getByText('Il faut au moins 2 joueurs.')).toBeVisible()
  // Le bouton principal de l'ecran, sans defiler, est alors « Inviter »
  await expect(page.getByRole('button', { name: 'Inviter', exact: true })).toBeInViewport({
    ratio: 1,
  })
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  const tom = await autreJoueur(browser, baseURL, back, tempsReel, 'Tom')
  await expect(lancer).toBeEnabled(VITE)
  await expect(page.getByText('Il faut au moins 2 joueurs.')).toBeHidden()
  // Quand on peut lancer, c'est le bouton principal : visible sans defiler
  await expect(lancer).toBeInViewport({ ratio: 1 })
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)
  await tom.contexte.close()
})

test("l'hote lance, tout le monde passe au jeu, rejoue, puis retourne a la salle", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const { back, tempsReel } = await hoteDansLaSalle(context, page)
  const tom = await autreJoueur(browser, baseURL, back, tempsReel, 'Tom')
  await expect(tom.page.getByText('L’hôte va lancer la partie.')).toBeVisible()
  await expect(tom.page.getByRole('button', { name: /^Lancer/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Lancer Dessine des mots' }).click()
  // Lea est la premiere arrivee : elle dessine en premier, Tom attend qu'elle choisisse
  await expect(page).toHaveURL(ADRESSE_JEU, VITE)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Choisis un mot à dessiner.' }),
  ).toBeVisible()
  await expect(tom.page).toHaveURL(ADRESSE_JEU, VITE)
  await expect(
    tom.page.getByRole('heading', { level: 1, name: 'Léa choisit un mot…' }),
  ).toBeVisible()
  for (const p of [page, tom.page]) await verifierSansDebordement(p)
  await verifierAccessibilite(tom.page)

  // La partie finit : l'hote peut rejouer, l'autre attend ; tous deux peuvent retourner a la salle
  back.terminerPartie(CODE)
  for (const p of [page, tom.page])
    await expect(p.getByRole('heading', { level: 1, name: 'La partie est finie.' })).toBeVisible(
      VITE,
    )
  await expect(tom.page.getByText('L’hôte peut relancer une partie.')).toBeVisible()
  await expect(tom.page.getByRole('button', { name: 'Rejouer' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Rejouer' })).toBeInViewport({ ratio: 1 })
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)
  await verifierAccessibilite(tom.page)

  await page.getByRole('button', { name: 'Rejouer' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Choisis un mot à dessiner.' }),
  ).toBeVisible(VITE)
  await expect(
    tom.page.getByRole('heading', { level: 1, name: 'Léa choisit un mot…' }),
  ).toBeVisible(VITE)

  // Seconde fin : retour a la salle, qui est de nouveau libre
  back.terminerPartie(CODE)
  await expect(page.getByRole('heading', { level: 1, name: 'La partie est finie.' })).toBeVisible(
    VITE,
  )
  await page.getByRole('button', { name: 'Retour à la salle' }).click()
  await expect(page).toHaveURL(ADRESSE_SALLE)
  await expect(page.getByRole('button', { name: 'Lancer Dessine des mots' })).toBeEnabled()
  await tom.contexte.close()
})

test('recharger en pleine partie ramene au jeu ; un invite qui arrive en retard y est amene aussi', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const { back, tempsReel } = await hoteDansLaSalle(context, page)
  const tom = await autreJoueur(browser, baseURL, back, tempsReel, 'Tom')
  await page.getByRole('button', { name: 'Lancer Dessine des mots' }).click()
  await expect(page).toHaveURL(ADRESSE_JEU, VITE)

  // Rechargement : meme ecran, meme partie
  await page.reload()
  await expect(page).toHaveURL(ADRESSE_JEU, VITE)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Choisis un mot à dessiner.' }),
  ).toBeVisible()

  // Retour a la salle : la partie est la, « Retour dans la partie » est le bouton principal et ramene au jeu
  await page.getByRole('button', { name: 'Retour à la salle' }).click()
  await expect(page).toHaveURL(ADRESSE_SALLE)
  await expect(page.getByText('Une partie de Dessine des mots est en cours.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Lancer/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Retour dans la partie' })).toBeInViewport({
    ratio: 1,
  })
  await verifierAccessibilite(page)
  await page.getByRole('button', { name: 'Retour dans la partie' }).click()
  await expect(page).toHaveURL(ADRESSE_JEU)

  // Un troisieme joueur ouvre le lien d'invitation apres le lancement : il regarde, sur l'ecran de jeu
  const zoe = await autreJoueur(browser, baseURL, back, tempsReel, 'Zoé')
  await expect(zoe.page).toHaveURL(ADRESSE_JEU, VITE)
  await expect(
    zoe.page.getByRole('heading', { level: 1, name: 'Léa choisit un mot…' }),
  ).toBeVisible()
  await zoe.contexte.close()
  await tom.contexte.close()
})

test('un lancement refuse par le back dit pourquoi, avec « Réessayer »', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const { back, tempsReel } = await hoteDansLaSalle(context, page)
  const tom = await autreJoueur(browser, baseURL, back, tempsReel, 'Tom')
  back.reponsesUneFois.push({
    cle: `POST /api/v1/salles/${CODE}/parties`,
    reponse: { statut: 403, corps: { error: { message: 'PAS_HOTE' } } },
  })
  await page.getByRole('button', { name: 'Lancer Dessine des mots' }).click()
  await expect(page.getByText('Seul l’hôte peut faire ça.')).toBeVisible()
  await expect(page).toHaveURL(ADRESSE_SALLE)
  await verifierSansDebordement(page)
  await verifierAccessibilite(page)

  await page.getByRole('button', { name: 'Réessayer' }).click()
  await expect(page).toHaveURL(ADRESSE_JEU, VITE)
  await tom.contexte.close()
})
