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
    creer: 'Créer une salle',
    creation: 'On prépare ta salle…',
    codeEtiquette: 'Code de la salle',
    codeRejoindre: 'Rejoindre',
  },
  salle: {
    titre: 'Salle',
    seul: 'On attend tes amis.',
    unJoueur: '1 joueur sur {max}',
    plusieursJoueurs: '{n} joueurs sur {max}',
    joueurs: 'Joueurs dans la salle',
    hote: 'Hôte',
    toi: 'toi',
    inviter: 'Inviter',
    copier: 'Copier le lien',
    copie: 'Lien copié',
    copierAMain: 'Copie le lien à la main.',
    lienEtiquette: 'Lien d’invitation',
    copierCode: 'Copier le code',
    codeCopie: 'Code copié',
    codeEtiquette: 'Code de la salle',
    copierCodeAMain: 'Copie le code à la main.',
    partageTitre: 'Soirée jeux',
    partageTexte: 'Rejoins-moi dans ma salle.',
    ouverteJusqua: 'Salle ouverte jusqu’à {heure}',
    quitter: 'Quitter la salle',
    quitterQuestion: 'Quitter la salle ?',
    quitterConfirmer: 'Quitter',
    quitterRester: 'Rester',
    arrivee: 'On t’installe dans la salle…',
    deplace: 'Tu es maintenant dans la salle {code}.',
    aRejoint: '{pseudo} a rejoint la salle.',
    aQuitte: '{pseudo} a quitté la salle.',
    aRenomme: '{ancien} s’appelle maintenant {nouveau}.',
    rejoindreCode: 'Rejoindre la salle {code}',
    lectureEnPanne: 'On n’arrive plus à mettre la liste à jour.',
    reconnexion: 'On te reconnecte…',
    enLigne: 'En ligne',
    horsLigne: 'Hors ligne',
    tropDOnglets: 'Tu as trop d’onglets ouverts. Ferme les autres, puis réessaie.',
    pageAncienne: 'Cette page est trop ancienne pour suivre la salle en direct.',
    recharger: 'Recharger la page',
  },
  jeu: {
    titre: 'La partie commence',
    corps: 'Le jeu arrive bientôt ici.',
    retour: 'Retour à la salle',
  },
  ailleurs: {
    titre: 'Tu es déjà dans une salle',
    corps: 'Tu es dans la salle {actuelle}. Rejoindre {code} te fait quitter celle-ci.',
    rejoindre: 'Rejoindre la salle {code}',
    rester: 'Rester dans ma salle',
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
    changer: 'Changer de pseudo',
  },
  changerPseudo: {
    titre: 'Changer de pseudo',
    enregistrer: 'Enregistrer',
    annuler: 'Annuler',
    fait: 'Pseudo changé.',
    pris: {
      passe: 'Quelqu’un a déjà ce pseudo dans cette salle.',
      sauf: 'Ton pseudo n’a pas changé.',
      faire: 'Choisis-en un autre.',
    },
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
  dessin: {
    zone: 'Zone de dessin',
    zoneLecture: 'Le dessin en cours',
    outils: 'Outils de dessin',
    crayon: 'Crayon',
    carre: 'Carré',
    rond: 'Rond',
    triangle: 'Triangle',
    pot: 'Pot',
    potNom: 'Pot de peinture',
    annuler: 'Annuler',
    couleurs: 'Couleurs',
    couleurGomme: '{nom} (gomme)',
    epaisseurs: 'Épaisseur du trait',
    epaisseur: {
      '0': 'Très fin',
      '1': 'Fin',
      '2': 'Moyen',
      '3': 'Épais',
    },
    remplissage: 'Forme',
    contour: 'Contour',
    plein: 'Plein',
    atelier: {
      titre: 'Atelier de dessin',
      intro: 'Dessine, puis regarde ton dessin comme les autres joueurs.',
      mode: 'Que veux-tu faire ?',
      dessiner: 'Je dessine',
      regarder: 'Je regarde',
      effacer: 'Tout effacer',
    },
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
    PAS_HOTE: {
      passe: 'Seul l’hôte peut faire ça.',
      sauf: 'Ta place dans la salle ne change pas.',
      faire: 'Demande à l’hôte de le faire.',
    },
    PARTIE_EN_COURS: {
      passe: 'Une partie est déjà en cours.',
      sauf: 'Rien n’a changé.',
      faire: 'Attends la fin de la partie.',
    },
    PARTIE_INTROUVABLE: {
      passe: 'Cette partie n’existe plus.',
      sauf: 'Tu n’as rien perdu.',
      faire: 'Reviens à la salle.',
    },
    JEU_INCONNU: {
      passe: 'Ce jeu n’existe pas.',
      sauf: 'Rien n’a changé.',
      faire: 'Choisis un autre jeu.',
    },
    NOMBRE_DE_JOUEURS_INVALIDE: {
      passe: 'Il n’y a pas le bon nombre de joueurs.',
      sauf: 'La salle ne change pas.',
      faire: 'Invite des amis, ou choisis un autre jeu.',
    },
    ACTION_ILLEGALE: {
      passe: 'Cette action n’est pas permise maintenant.',
      sauf: 'Rien n’a changé.',
      faire: 'Regarde l’écran, puis réessaie.',
    },
    PAS_DEVINEUR: {
      passe: 'Tu ne peux pas deviner maintenant.',
      sauf: 'Rien n’a changé.',
      faire: 'Attends le prochain dessin.',
    },
    PARTIE_TERMINEE: {
      passe: 'La partie est terminée.',
      sauf: 'Tu n’as rien perdu.',
      faire: 'Reviens à la salle pour en lancer une autre.',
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
