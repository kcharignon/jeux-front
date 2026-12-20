import type { CodeAffiche } from '../api/erreurs'

/** Trois phrases : ce qui s'est passe, ce qui est sauf, quoi faire (docs/principes-produit.md §4). */
export interface TexteErreur {
  readonly passe: string
  readonly sauf: string
  readonly faire: string
}

// Tous les textes de l'interface (CLAUDE.md : jamais de chaine en dur dans un composant).
// Voix : tutoiement, phrases courtes (15 mots au plus), pas de « ! », pas de terme technique (docs/principes-produit.md).
export const fr = {
  app: {
    nom: 'Soirée jeux',
  },
  accueil: {
    titre: 'Soirée jeux',
    intro: 'Des jeux de société en ligne, entre proches.',
    salut: 'Salut',
  },
  commun: {
    patienter: 'Un instant…',
    reessayer: 'Réessayer',
    retourAccueil: 'Retour à l’accueil',
  },
  session: {
    chargement: 'On te retrouve…',
  },
  pseudo: {
    titre: 'Choisis ton pseudo',
    etiquette: 'Ton pseudo',
    invite: 'Tu es invité dans la salle {code}.',
    continuer: 'Continuer',
    rejoindre: 'Rejoindre la salle',
  },
  introuvable: {
    passe: 'Cette page n’existe pas.',
    sauf: 'Tu n’as rien perdu.',
    faire: 'Reviens à l’accueil pour continuer.',
  },
  duree: {
    instant: 'un instant',
    seconde: '{n} seconde',
    secondes: '{n} secondes',
    minutes: '{n} minutes',
  },
  design: {
    titre: 'Catalogue de design',
    intro:
      'Les couleurs, les composants et les illustrations de Soirée jeux, en clair et en sombre.',
    couleurs: 'Couleurs',
    boutons: 'Boutons',
    bouton: {
      primaire: 'Continuer',
      secondaire: 'Rester',
      discret: 'Retour à l’accueil',
      chargement: 'Un instant…',
    },
    champs: 'Champs',
    champ: {
      etiquette: 'Ton pseudo',
      aide: 'De 2 à 20 caractères.',
      erreur: 'Ce pseudo ne convient pas.',
    },
    messages: 'Messages',
    etiquettes: 'Étiquettes',
    etiquette: {
      hote: 'Hôte',
      toi: 'toi',
    },
    illustrations: 'Illustrations',
    illustration: {
      heros: 'Accueil',
      attente: 'Salle en attente',
      erreur: 'Erreur',
      introuvable: 'Introuvable',
      de: 'Dé',
      pion: 'Pion',
      cartes: 'Cartes',
    },
    planche: {
      clair: 'Thème clair',
      sombre: 'Thème sombre',
    },
  },
  // Un code de plus dans le contrat du back fait echouer vue-tsc ici : il faut ecrire son texte.
  erreurs: {
    REQUETE_INVALIDE: {
      passe: 'Ça n’a pas marché.',
      sauf: 'Rien n’a changé.',
      faire: 'Réessaie dans un instant.',
    },
    PSEUDO_INVALIDE: {
      passe: 'Ce pseudo ne convient pas.',
      sauf: 'Rien n’a été enregistré.',
      faire: 'Choisis un pseudo de 2 à 20 caractères.',
    },
    NON_AUTHENTIFIE: {
      passe: 'On ne te reconnaît plus.',
      sauf: 'Tu peux revenir tout de suite.',
      faire: 'Choisis ton pseudo pour continuer.',
    },
    PAS_DANS_LA_SALLE: {
      passe: 'Tu n’es plus dans cette salle.',
      sauf: 'Tu n’as rien perdu.',
      faire: 'Rejoins-la à nouveau ou crée une autre salle.',
    },
    SALLE_INTROUVABLE: {
      passe: 'Cette salle n’existe pas ou n’existe plus.',
      sauf: 'Ton pseudo est gardé.',
      faire: 'Vérifie le code ou crée ta salle.',
    },
    SALLE_PLEINE: {
      passe: 'La salle est déjà pleine.',
      sauf: 'Ton pseudo est gardé.',
      faire: 'Réessaie quand quelqu’un part, ou crée ta salle.',
    },
    PSEUDO_DEJA_PRIS: {
      passe: 'Quelqu’un a déjà ce pseudo dans cette salle.',
      sauf: 'Le lien d’invitation marche toujours.',
      faire: 'Choisis un autre pseudo pour entrer.',
    },
    TROP_DE_REQUETES: {
      passe: 'Beaucoup de monde arrive en même temps.',
      sauf: 'Rien n’est perdu.',
      faire: 'Réessaie dans {duree}.',
    },
    ERREUR_INTERNE: {
      passe: 'Un souci est survenu de notre côté.',
      sauf: 'Tu n’as rien perdu.',
      faire: 'Réessaie dans un instant.',
    },
    RESEAU: {
      passe: 'On n’arrive pas à joindre le site.',
      sauf: 'Rien n’a changé.',
      faire: 'Vérifie que tu as internet, puis réessaie.',
    },
    INCONNU: {
      passe: 'Ça n’a pas marché.',
      sauf: 'Rien n’a changé.',
      faire: 'Réessaie dans un instant.',
    },
  } satisfies Record<CodeAffiche, TexteErreur>,
} as const
