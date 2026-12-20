// Tous les textes de l'interface (CLAUDE.md : jamais de chaine en dur dans un composant).
// Voix : tutoiement, phrases courtes (15 mots au plus), pas de « ! », pas de terme technique (docs/principes-produit.md).
export const fr = {
  app: {
    nom: 'Soirée jeux',
  },
  accueil: {
    titre: 'Soirée jeux',
    intro: 'Des jeux de société en ligne, entre proches.',
  },
  commun: {
    patienter: 'Un instant…',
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
  erreurs: {
    exemple: {
      passe: 'Un souci est survenu de notre côté.',
      sauf: 'Tu n’as rien perdu.',
      faire: 'Réessaie dans un instant.',
    },
  },
} as const
