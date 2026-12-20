import { t } from '../../i18n'

/** Lien d'invitation : compose ICI (le back ne rend que le code). Ni uuid ni pseudo dedans. */
export function lienInvitation(code: string, origine: string = globalThis.location.origin): string {
  return `${origine}/salle/${code}`
}

/** `partage` : la feuille de partage s'est ouverte ; `annule` : le joueur l'a fermee (pas une erreur) ; `copie` / `refuse` : presse-papiers. */
export type ResultatInvitation = 'partage' | 'annule' | 'copie' | 'refuse'

/** Copie un texte dans le presse-papiers. Faux si le navigateur le refuse ou n'en a pas : l'appelant montre alors le texte a copier a la main. */
async function copierTexte(texte: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texte)
    return true
  } catch {
    return false
  }
}

export const copierLien = copierTexte

/** Copie le code seul (majuscules, sans espace) : celui qu'on dicte ou qu'on colle dans « Rejoindre ». Le code n'est pas un secret. */
export function copierCode(code: string): Promise<boolean> {
  return copierTexte(code.replace(/\s+/g, '').toUpperCase())
}

/** « Inviter » : partage natif du telephone s'il existe, sinon copie du lien. */
export async function inviter(code: string): Promise<ResultatInvitation> {
  const lien = lienInvitation(code)
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: t('salle.partageTitre'),
        text: t('salle.partageTexte'),
        url: lien,
      })
      return 'partage'
    } catch (erreur) {
      // Le joueur a ferme la feuille de partage : il a change d'avis, ce n'est pas une panne.
      if (erreur instanceof DOMException && erreur.name === 'AbortError') return 'annule'
      // Partage impossible (autre erreur) : on retombe sur la copie.
    }
  }
  return (await copierLien(lien)) ? 'copie' : 'refuse'
}
