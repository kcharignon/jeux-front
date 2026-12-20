import type { BrowserContext } from '@playwright/test'

import { FauxBack } from '../tests/faux-back'

export interface RequeteApi {
  methode: string
  chemin: string
  /** `true` quand la requete portait un en-tete Authorization (jamais sa valeur). */
  avecAutorisation: boolean
}

/**
 * Branche un faux back (tests/faux-back.ts) sur TOUT un contexte de navigateur : les tests de bout en bout ne touchent jamais un
 * vrai serveur. Chaque requete `/api/v1/…` est repondue ici ; les autres (fichiers de l'application) passent normalement.
 */
export async function brancherFauxBack(
  contexte: BrowserContext,
  back: FauxBack = new FauxBack(),
): Promise<{ back: FauxBack; requetes: RequeteApi[] }> {
  const requetes: RequeteApi[] = []
  await contexte.route('**/api/v1/**', async (route) => {
    const requete = route.request()
    const url = new URL(requete.url())
    const texte = requete.postData()
    const autorisation = requete.headers()['authorization'] ?? null
    requetes.push({
      methode: requete.method(),
      chemin: url.pathname,
      avecAutorisation: autorisation !== null,
    })
    const reponse = back.traiter({
      methode: requete.method(),
      chemin: url.pathname,
      authorization: autorisation,
      corps: texte === null ? null : (JSON.parse(texte) as unknown),
    })
    await route.fulfill({
      status: reponse.statut,
      contentType: 'application/json',
      headers: { 'Cache-Control': 'no-store', ...reponse.entetes },
      ...(reponse.statut === 204 ? {} : { body: JSON.stringify(reponse.corps) }),
    })
  })
  return { back, requetes }
}
