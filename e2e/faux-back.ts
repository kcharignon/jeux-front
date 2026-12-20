import type { BrowserContext } from '@playwright/test'

import { FauxBack } from '../tests/faux-back'
import type { FauxTempsReel } from '../tests/faux-temps-reel'
import { brancherFauxTempsReel, creerFauxTempsReel } from './faux-temps-reel'

export interface RequeteApi {
  methode: string
  chemin: string
  /** `true` quand la requete portait un en-tete Authorization (jamais sa valeur). */
  avecAutorisation: boolean
}

/**
 * Branche un faux back (tests/faux-back.ts) sur TOUT un contexte de navigateur : les tests de bout en bout ne touchent jamais un
 * vrai serveur. Chaque requete `/api/v1/…` est repondue ici ; les autres (fichiers de l'application) passent normalement.
 *
 * Le temps reel l'est aussi : la page ouvre son WebSocket comme en vrai, un faux serveur temps reel lui repond (le sien, ou celui
 * qu'on partage entre plusieurs contextes). Ses demandes de ticket ne sont PAS dans `requetes` (qui liste les appels de
 * l'ecran) : elles sont comptees a part dans `tickets`.
 */
export async function brancherFauxBack(
  contexte: BrowserContext,
  back: FauxBack = new FauxBack(),
  partage?: FauxTempsReel,
): Promise<{
  back: FauxBack
  requetes: RequeteApi[]
  tempsReel: FauxTempsReel
  tickets: () => number
}> {
  const requetes: RequeteApi[] = []
  let tickets = 0
  let tempsReel: FauxTempsReel
  if (partage) {
    await brancherFauxTempsReel(contexte, partage)
    tempsReel = partage
  } else {
    tempsReel = await creerFauxTempsReel(contexte, back)
  }
  await contexte.route('**/api/v1/**', async (route) => {
    const requete = route.request()
    const url = new URL(requete.url())
    const texte = requete.postData()
    const autorisation = requete.headers()['authorization'] ?? null
    if (url.pathname === '/api/v1/realtime/tickets') tickets += 1
    else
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
  return { back, requetes, tempsReel, tickets: () => tickets }
}
