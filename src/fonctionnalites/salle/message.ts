import { ref } from 'vue'

/**
 * Petit mot a afficher en haut de la salle ou l'on vient d'arriver (« Tu es maintenant dans la salle X » quand un autre
 * onglet a change de salle). Il se vide quand on quitte la salle. Aucune donnee de joueur dedans.
 */
export const messageDeSalle = ref<string | null>(null)
