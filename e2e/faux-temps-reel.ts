import type { BrowserContext, WebSocketRoute } from '@playwright/test'

import type { FauxBack } from '../tests/faux-back'
import { FauxTempsReel, type ConnexionServeur } from '../tests/faux-temps-reel'

/**
 * Branche un faux serveur temps reel (tests/faux-temps-reel.ts) sur TOUT un contexte : chaque WebSocket que la page ouvre vers
 * `/ws` est repondue ici (`page.routeWebSocket`), jamais un vrai serveur. Il s'appuie sur le meme faux back que le REST : une arrivee
 * faite par `back.ajouterMembre` ou par un autre contexte arrive en direct dans la page. Plusieurs contextes peuvent partager le
 * meme faux serveur (deux joueurs, deux navigateurs).
 */
export async function brancherFauxTempsReel(
  contexte: BrowserContext,
  serveur: FauxTempsReel,
): Promise<void> {
  await contexte.routeWebSocket(/\/ws$/, (route: WebSocketRoute) => {
    const connexion: ConnexionServeur = {
      adresse: route.url(),
      envoyer: (trame) => route.send(trame),
      fermer: (code) => void route.close({ code }),
    }
    serveur.ouvrir(connexion)
    route.onMessage((message) => {
      serveur.recevoir(connexion, typeof message === 'string' ? message : message.toString('utf8'))
    })
    route.onClose(() => serveur.fermee(connexion))
  })
}

/** Un faux serveur temps reel sur ce faux back, branche sur ce contexte. */
export async function creerFauxTempsReel(
  contexte: BrowserContext,
  back: FauxBack,
): Promise<FauxTempsReel> {
  const serveur = new FauxTempsReel(back)
  await brancherFauxTempsReel(contexte, serveur)
  return serveur
}
