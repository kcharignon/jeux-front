import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

// Le moteur de dessin dans le NAVIGATEUR : les memes empreintes que les vecteurs d'essai (docs/dessin-vecteurs.json) dans
// Chromium (projet « telephone »), WebKit (iPhone) et Firefox. Le test charge le vrai module du depot par le serveur de
// developpement ; il n'appelle aucune route d'API.
interface Vecteur {
  readonly nom: string
  readonly empreinte: string
  readonly casesColorees: number
  readonly actions: readonly unknown[]
}
const vecteurs = (
  JSON.parse(readFileSync('docs/dessin-vecteurs.json', 'utf8')) as { vecteurs: Vecteur[] }
).vecteurs

interface Resultat {
  readonly empreintes: { nom: string; empreinte: string; casesColorees: number }[]
  /** Le meilleur de trois rejeux du plus gros vecteur, en ms. */
  readonly duree: number
  readonly nombreActions: number
  readonly imageData: { largeur: number; hauteur: number; pixelsRendus: boolean }
}

test('le moteur de dessin donne les memes empreintes dans le navigateur, en moins de 100 ms @moteur', async ({
  page,
}) => {
  // Une page HTML vide du meme site : on a seulement besoin de l'origine du serveur de developpement (et d'un document HTML
  // pour creer un canevas), pas de l'application.
  await page.route('**/page-vide.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>vide</title>' }),
  )
  await page.goto('/page-vide.html')
  const resultat = (await page.evaluate(`(async () => {
    const moteur = await import('/src/fonctionnalites/dessin/index.ts')
    const vecteurs = ${JSON.stringify(vecteurs)}
    const empreintes = vecteurs.map((vecteur) => {
      const grille = moteur.rejouer(vecteur.actions)
      return {
        nom: vecteur.nom,
        empreinte: moteur.empreinteGrille(grille),
        casesColorees: grille.filter((c) => c !== 0).length,
      }
    })

    // 400 actions rejouees : le meilleur de trois essais, apres un essai pour chauffer.
    const gros = vecteurs.find((v) => v.nom === 'dessin-aleatoire-400-actions')
    moteur.rejouer(gros.actions)
    let duree = Infinity
    for (let essai = 0; essai < 3; essai++) {
      const debut = performance.now()
      moteur.rejouer(gros.actions)
      duree = Math.min(duree, performance.now() - debut)
    }

    // Le rendu : un vrai ImageData, pose sur un canevas puis relu, pixel pour pixel.
    const grille = moteur.rejouer(vecteurs.find((v) => v.nom === 'dessin-maison').actions)
    const image = moteur.grilleEnImageData(grille, 'clair')
    const canevas = document.createElement('canvas')
    canevas.width = image.width
    canevas.height = image.height
    const contexte = canevas.getContext('2d')
    contexte.putImageData(image, 0, 0)
    const relu = contexte.getImageData(0, 0, image.width, image.height).data
    const pixelsRendus = image instanceof ImageData && relu.every((valeur, k) => valeur === image.data[k])

    return {
      empreintes,
      duree,
      nombreActions: gros.actions.length,
      imageData: { largeur: image.width, hauteur: image.height, pixelsRendus },
    }
  })()`)) as Resultat

  expect(resultat.empreintes).toEqual(
    vecteurs.map(({ nom, empreinte, casesColorees }) => ({ nom, empreinte, casesColorees })),
  )
  expect(resultat.nombreActions).toBeGreaterThanOrEqual(400)
  expect(
    resultat.duree,
    `${resultat.nombreActions} actions rejouees en ${resultat.duree} ms`,
  ).toBeLessThan(100)
  expect(resultat.imageData).toEqual({ largeur: 320, hauteur: 240, pixelsRendus: true })
})
