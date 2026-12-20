import { t } from '../../i18n'

/** Lien d'invitation : compose ICI (le back ne rend que le code). Ni uuid ni pseudo dedans. */
export function lienInvitation(code: string, origine: string = globalThis.location.origin): string {
  return `${origine}/salle/${code}`
}

/** `partage` : la feuille de partage s'est ouverte ; `annule` : le joueur l'a fermee (pas une erreur) ; `copie` / `refuse` : presse-papiers. */
export type ResultatInvitation = 'partage' | 'annule' | 'copie' | 'refuse'

export async function copierLien(lien: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(lien)
    return true
  } catch {
    return false
  }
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
