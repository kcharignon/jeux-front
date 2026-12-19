# Principes produit de Soirée jeux

**Référence** pour tout écran, texte, message d'erreur, libellé et enchaînement de gestes (skill `/jeux-po`). Les joueurs sont des proches du propriétaire sur téléphone, **pas des techniciens** : le produit se juge au **premier essai d'un proche, seul, sans explication**. En cas de désaccord entre un ticket et ce fichier, ce fichier gagne ; le propriétaire peut le modifier.

## 1. Règles de parcours

1. **Rejoindre en deux touches** depuis un lien d'invitation : ouvrir le lien, saisir son pseudo. Aucune inscription, aucun mot de passe, aucun e-mail.
2. **Une décision par écran.** Un bouton principal, visible sans défiler à 360 px de large.
3. **Ne rien redemander de ce qu'on sait déjà** : le pseudo déjà donné (pré-rempli), la salle du lien, le jeu déjà choisi.
4. **Créer une salle et inviter** : au plus trois touches (choisir le jeu, créer, partager le lien) ; le lien se partage par le partage du téléphone ou se copie en une touche.
5. **L'attente est un état, pas un vide** : « On attend 2 joueurs », « C'est à Léa de jouer », « Léa est partie, on l'attend un peu ». Toujours qui, toujours pourquoi.
6. **Se reconnecter ne demande rien** : la reprise est automatique ; un joueur qui revient retrouve sa place sans geste.
7. **Annuler et quitter sont simples** et sans reproche ; une partie abandonnée se termine proprement pour les autres.
8. **Compter les touches** avant et après chaque changement : on n'en ajoute pas sans en retirer.

## 2. Règles de texte

- **Tutoiement** partout (« Choisis ton pseudo », « C'est ton tour »). Jamais « vous », « votre », ni d'impératif en « -ez ».
- **Phrases de 15 mots au plus.** Un mot par chose. Aucun point d'exclamation.
- **Aucun terme technique** à l'écran : pas de « session », « serveur », « WebSocket », « erreur 500 », « timeout », « ticket », « synchronisation ».
- **Aucun avertissement superflu** : l'écran sert l'action en cours. Les mentions utiles (vie privée, conditions) vivent dans une page à part, liée discrètement.
- Les règles d'un jeu s'affichent par une aide **courte** (« Comment on joue ? », cinq lignes au plus, des images quand c'est possible), jamais le livret entier.
- **Test de voix** : un test automatique échoue si un « vous », un impératif en « -ez », un point d'exclamation ou une phrase trop longue apparaît dans les textes.

## 3. Glossaire (un concept = un mot)

| À dire | À ne pas dire |
|---|---|
| **salle** (là où on se retrouve) | lobby, session, table, room |
| **partie** (le jeu en cours) | match, game, manche (sauf si c'est la règle du jeu) |
| **joueur**, **pseudo** | utilisateur, compte, identifiant |
| **code de la salle** | token, clé, identifiant de salle |
| **lien d'invitation**, **inviter** | URL, partager un token |
| **créer une salle**, **rejoindre** | initialiser, se connecter à |
| **C'est ton tour** / **C'est à {pseudo} de jouer** | action requise, en attente d'input |
| **Retour dans la partie** | reconnexion réussie |
| **Quitter la salle** | se déconnecter, abandonner (réserver « abandonner » à la règle du jeu) |

Une décision de vocabulaire se prend **ici**, puis par un ticket de balayage : jamais un écran à la fois.

## 4. Erreurs : trois phrases

Chaque erreur dit : **ce qui s'est passé**, **ce qui est sauf**, **une action** possible. Jamais de code visible. Exemples :

- `ROOM_FULL` : « La salle est pleine. Ta place n'est pas perdue pour une autre salle. Demande à créer une nouvelle partie. »
- `NOT_YOUR_TURN` : « Ce n'est pas encore ton tour. Rien n'a bougé. Attends la fin du tour de {pseudo}. »
- Connexion perdue : « On te reconnecte… » (aucune action demandée tant que ça se rétablit).

Le texte vient d'un **code stable** du back traduit côté front (`errors` dans `fr.ts`) ; on reformule le texte, jamais le code.

## 5. Jouer ensemble

- **Aucune règle ne punit la déconnexion** : une grâce, la reprise silencieuse, et l'abandon seulement après un temps décidé avec le propriétaire.
- **Chronomètres facultatifs** par défaut ; s'il y en a un, il se voit bien avant d'expirer.
- **Aucun classement public** ni comparaison entre joueurs sans décision du propriétaire.
- **Son et vibration désactivés** par défaut.
- **Information cachée** : ce qu'un joueur voit de sa main n'est jamais montré aux autres, même brièvement (pas de flash à l'écran, pas de miniature partagée).

## 6. Accessibilité (rappel)

Contraste AA dans les deux thèmes, cibles ≥ 44 px, clavier complet, jamais la couleur seule pour une information de jeu, `prefers-reduced-motion`, annonces `aria-live` polies des événements importants (changement de tour, fin de partie).
