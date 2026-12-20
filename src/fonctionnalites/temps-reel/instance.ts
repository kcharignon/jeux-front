import { unwrap } from '../../api/client'
import { clientApi } from '../../api/instance'
import type { SocketLike } from './client'

// Ce que la connexion temps reel demande au monde exterieur : une adresse, un WebSocket, un ticket. Un seul endroit les
// fournit (`definirTempsReel`, main.ts) ; les tests y mettent un faux, ou rien (pas de temps reel : la lecture reguliere
// de la salle fait le travail, comme avant).
export interface FabriqueTempsReel {
  /** Adresse du WebSocket (`wss://…/ws`). */
  url: string
  creerSocket: (url: string) => SocketLike
  /** Un ticket NEUF (`POST /api/v1/realtime/tickets`). Secret : jamais garde, jamais affiche. */
  demanderTicket: () => Promise<string>
  hasard?: () => number
}

let courante: FabriqueTempsReel | null = null

export function tempsReel(): FabriqueTempsReel | null {
  return courante
}

export function definirTempsReel(fabrique: FabriqueTempsReel | null): void {
  courante = fabrique
}

/**
 * L'adresse du WebSocket : celle de `VITE_TEMPS_REEL_URL` si elle est donnee, sinon `/ws` sur l'origine de la page (en
 * production la bordure route `/ws`, en developpement le serveur Vite le relaie vers le serveur temps reel).
 */
export function adresseTempsReel(
  origine: { protocol: string; host: string },
  configuree: string | undefined,
): string {
  if (configuree !== undefined && configuree !== '') return configuree
  return `${origine.protocol === 'https:' ? 'wss:' : 'ws:'}//${origine.host}/ws`
}

/** La fabrique du navigateur : le vrai `WebSocket`, le vrai ticket. */
export function fabriqueNavigateur(): FabriqueTempsReel {
  return {
    url: adresseTempsReel(
      globalThis.location,
      import.meta.env.VITE_TEMPS_REEL_URL as string | undefined,
    ),
    creerSocket: (url) => new WebSocket(url),
    demanderTicket: async () => (await unwrap(clientApi().POST('/api/v1/realtime/tickets'))).ticket,
  }
}
