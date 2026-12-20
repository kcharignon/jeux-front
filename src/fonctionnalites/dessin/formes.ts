import { colorerIntervalle, intervalleDisque } from './pinceau'
import { EPAISSEURS, type ActionForme, type Grille } from './types'

/**
 * Peint une forme. Un glissement va de (x0, y0) a (x1, y1) ; c = max(|dx|, |dy|) ; la case englobante part de (x0, y0) dans le
 * sens du glissement (une composante nulle compte comme positive) et fait c+1 cases de cote, bouts inclus. Dans le repere
 * local (i, j) de cette case, (0, 0) est la case (x0, y0), i va dans le sens de x et j dans celui de y. Les cases hors de la
 * grille sont ignorees. Contour = bande de `t` cases A L'INTERIEUR de la case englobante (t = EPAISSEURS[epaisseur]).
 */
export function peindreForme(grille: Grille, action: ActionForme): void {
  const { forme, x0, y0, couleur, plein } = action
  const dx = action.x1 - x0
  const dy = action.y1 - y0
  const c = Math.max(Math.abs(dx), Math.abs(dy))
  const sx = dx < 0 ? -1 : 1
  const sy = dy < 0 ? -1 : 1
  const n = c + 1
  const t = EPAISSEURS[action.epaisseur] ?? 0
  // Largeur de la bande le long de l'hypotenuse : t × √2 arrondi (t + ⌊t/2⌋), pour qu'elle paraisse aussi epaisse que les jambes.
  const th = t + (t >> 1)

  for (let j = 0; j < n; j++) {
    const y = y0 + sy * j
    // Les colonnes locales ia..ib de cette ligne, ramenees a la grille (le sens de x peut etre inverse).
    const bande = (ia: number, ib: number) => {
      if (ia > ib) return
      const a = x0 + sx * ia
      const b = x0 + sx * ib
      colorerIntervalle(grille, y, Math.min(a, b), Math.max(a, b), couleur)
    }

    if (forme === 'carre') {
      if (plein || j < t || j >= n - t) bande(0, c)
      else {
        bande(0, t - 1)
        bande(n - t, c)
      }
    } else if (forme === 'triangle') {
      // Cases (i, j) avec i + j ≤ c : l'angle droit est en (0, 0), l'hypotenuse relie (c, 0) a (0, c).
      const dernier = c - j
      if (plein || j < t) bande(0, dernier)
      else {
        const gauche = Math.min(t - 1, dernier)
        const hypotenuse = Math.max(0, dernier - th + 1)
        if (hypotenuse <= gauche + 1) bande(0, dernier)
        else {
          bande(0, gauche)
          bande(hypotenuse, dernier)
        }
      }
    } else {
      // Disque inscrit ; contour = disque moins le disque inscrit dans la case reduite de t cases de chaque cote.
      const dehors = intervalleDisque(n, j, n)
      const dedans = n - 2 * t > 0 && !plein ? intervalleDisque(n, j, n - 2 * t) : null
      if (dedans === null || dedans.debut > dedans.fin) bande(dehors.debut, dehors.fin)
      else {
        bande(dehors.debut, dedans.debut - 1)
        bande(dedans.fin + 1, dehors.fin)
      }
    }
  }
}
