import { ErreurApi, type CodeAffiche } from '../api/erreurs'
import { interpoler, t } from '.'
import { fr, type TexteErreur } from './fr'

/** « 7 secondes » jusqu'a 90 s, « 9 minutes » au-dela (le plafond des essais de code inconnu peut valoir plusieurs minutes). */
export function formaterDuree(secondes: number | null): string {
  if (secondes === null || secondes <= 0) return t('duree.instant')
  if (secondes === 1) return t('duree.seconde', { n: 1 })
  if (secondes <= 90) return t('duree.secondes', { n: secondes })
  return t('duree.minutes', { n: Math.ceil(secondes / 60) })
}

/** Le code qui decrit une erreur : un code du contrat, `RESEAU` (pas de reponse) ou `INCONNU` (tout le reste). */
export function codeDeErreur(erreur: unknown): CodeAffiche {
  return erreur instanceof ErreurApi ? erreur.code : 'INCONNU'
}

/** Les trois phrases a montrer pour une erreur (jamais le texte du serveur : il ne rend qu'un code). */
export function texteErreur(erreur: unknown): TexteErreur {
  const code = codeDeErreur(erreur)
  const texte = fr.erreurs[code]
  const duree = formaterDuree(erreur instanceof ErreurApi ? erreur.reessayerDans : null)
  return {
    passe: interpoler(texte.passe, { duree }),
    sauf: interpoler(texte.sauf, { duree }),
    faire: interpoler(texte.faire, { duree }),
  }
}
