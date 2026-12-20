# Principes produit de Soirée jeux

**Référence** pour tout écran, texte, message d'erreur, libellé et enchaînement de gestes (skill `/jeux-po`). Les joueurs sont des proches du propriétaire sur téléphone, **pas des techniciens** : le produit se juge au **premier essai d'un proche, seul, sans explication**. En cas de désaccord entre un ticket et ce fichier, ce fichier gagne ; le propriétaire peut le modifier.

## 1. Règles de parcours

1. **Rejoindre en deux touches** depuis un lien d'invitation : ouvrir le lien, saisir son pseudo (« saisir » = taper et valider : un geste). Aucune inscription, aucun mot de passe, aucun e-mail. **Un joueur déjà reconnu par son navigateur n'a qu'à ouvrir le lien** : une touche.
2. **Une décision par écran.** Un bouton principal, visible sans défiler à 360 px de large.
3. **Ne rien redemander de ce qu'on sait déjà** : le pseudo déjà donné (jamais redemandé tant que le navigateur reconnaît le joueur ; pré-rempli s'il a dû être redonné), la salle du lien, le jeu déjà choisi.
4. **Créer une salle et inviter** : au plus trois touches (choisir le jeu, créer, partager le lien) ; le lien se partage par le partage du téléphone ou se copie en une touche. Au tout premier passage, le pseudo compte pour une des trois (pseudo, créer, inviter) tant qu'il n'y a pas de choix de jeu ; avec le jeu, le choix se fond dans « Créer une salle ».
5. **L'attente est un état, pas un vide** : « On attend 2 joueurs », « C'est à Léa de jouer », « Léa est partie, on l'attend un peu ». Toujours qui, toujours pourquoi.
6. **Se reconnecter ne demande rien** : la reprise est automatique ; un joueur qui revient retrouve sa place et son pseudo d'origine sans geste (rafraîchir la page, rouvrir le lien).
7. **Annuler et quitter sont simples** et sans reproche (quitter une salle demande une question courte à deux boutons, décision par défaut du 2026-12-20) ; une partie abandonnée se termine proprement pour les autres.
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
| **hôte** (celui qui a créé la salle, ou son successeur) | chef, admin, propriétaire, master |

Le vocabulaire du contrat du back (salle, joueur, pseudo, rejoindre, quitter, hôte) est celui de l'écran : un même mot dans l'API, le code et le texte. L'identifiant du joueur (uuid) n'existe pas pour lui : il ne le voit, ne le lit et ne le dit jamais.

Une décision de vocabulaire se prend **ici**, puis par un ticket de balayage : jamais un écran à la fois.

## 4. Erreurs : trois phrases

Chaque erreur dit : **ce qui s'est passé**, **ce qui est sauf**, **une action** possible. Jamais de code visible. Chaque phrase tient en **15 mots au plus**, sans point d'exclamation, sans terme technique, au tutoiement.

Le texte vient d'un **code stable** du back, **en français et en majuscules** depuis le 2026-12-19 (schéma `CodeErreur` du contrat, `../jeux-back/docs/api/openapi.json`), traduit côté front (`errors` dans `fr.ts`, table typée sur cet enum) ; on reformule le texte, jamais le code. Un code ajouté par le back n'a pas de texte tant que cette table ne l'a pas : la compilation échoue, et on écrit d'abord ses trois phrases ici.

| Code | Ce qui s'est passé | Ce qui est sauf | Action | Boutons |
|---|---|---|---|---|
| `PSEUDO_INVALIDE` | Ce pseudo ne convient pas. | Rien n'a été enregistré. | Choisis un pseudo de 2 à 20 caractères. | le champ (texte gardé, curseur dedans) |
| `NON_AUTHENTIFIE` | On ne te reconnaît plus. | Tu peux revenir tout de suite. | Choisis ton pseudo pour continuer. | l'écran du pseudo |
| `PAS_DANS_LA_SALLE` | Tu n'es plus dans cette salle. | Tu n'as rien perdu. | Rejoins-la à nouveau ou crée une autre salle. | **Rejoindre**, **Créer une salle** |
| `SALLE_INTROUVABLE` | Cette salle n'existe pas ou n'existe plus. | Ton pseudo est gardé. | Vérifie le code ou crée ta salle. | **Créer une salle**, **Retour à l'accueil** |
| `SALLE_PLEINE` | La salle est déjà pleine. | Ton pseudo est gardé. | Réessaie quand quelqu'un part, ou crée ta salle. | **Réessayer**, **Créer une salle** |
| `PSEUDO_DEJA_PRIS` | Quelqu'un a déjà ce pseudo dans cette salle. | Le lien d'invitation marche toujours. | Choisis un autre pseudo pour entrer. | le champ, **Rejoindre** (le même joueur rentre sous le pseudo corrigé) |
| `TROP_DE_REQUETES` | Beaucoup de monde arrive en même temps. | Rien n'est perdu. | Réessaie dans {durée}. | **Réessayer** (actif après le délai donné par le back) |
| `ERREUR_INTERNE` | Un souci est survenu de notre côté. | Tu n'as rien perdu. | Réessaie dans un instant. | **Réessayer** |
| `REQUETE_INVALIDE` | Ça n'a pas marché. | Rien n'a changé. | Réessaie dans un instant. | **Réessayer** |

Codes **propres au front** (absents du contrat, jamais envoyés par le back) :

| Code | Ce qui s'est passé | Ce qui est sauf | Action | Boutons |
|---|---|---|---|---|
| `RESEAU` (aucune réponse) | On n'arrive pas à joindre le site. | Rien n'a changé. | Vérifie que tu as internet, puis réessaie. | **Réessayer** (reprise seule au retour du réseau) |
| `INCONNU` (code ou statut inattendu) | Ça n'a pas marché. | Rien n'a changé. | Réessaie dans un instant. | **Réessayer** |

Règles d'affichage :

- **Erreur d'un champ** (`PSEUDO_INVALIDE`, `PSEUDO_DEJA_PRIS`) : sous le champ, qui garde ce que le joueur a tapé ; lue par le lecteur d'écran (`role="alert"`). **Erreur d'une action** (le reste) : un panneau, dont le bouton principal est l'action la plus probable.
- Une erreur n'est **jamais une faute** : pas d'icône d'alarme seule, pas de « Erreur » en titre.
- Un `404` ou un `409` attendu (lien d'une salle fermée, salle pleine) est un **état normal** de l'écran, pas une exception : il a son panneau et ses boutons.
- Connexion perdue pendant une partie : « On te reconnecte… » (aucune action demandée tant que ça se rétablit).
- `{durée}` : « {n} secondes » jusqu'à 90 secondes, « {n} minutes » au-delà (le plafond des essais de code inconnu peut valoir plusieurs minutes).
- Codes du **protocole temps réel** (message `error`, en français comme l'API, `../jeux-back/docs/realtime/protocole.md`) : `PAS_TON_TOUR`, `ACTION_ILLEGALE`, `SALLE_PLEINE`, `TROP_DE_REQUETES`, `VERSION_NON_SUPPORTEE`. `SALLE_PLEINE` et `TROP_DE_REQUETES` reprennent les textes ci-dessus ; les trois autres sont écrits avec JF-006 et JF-007. Premier texte prévu, `PAS_TON_TOUR` : « Ce n'est pas encore ton tour. Rien n'a bougé. Attends la fin du tour de {pseudo}. »

## 5. Jouer ensemble

- **Aucune règle ne punit la déconnexion** : une grâce, la reprise silencieuse, et l'abandon seulement après un temps décidé avec le propriétaire.
- **Chronomètres facultatifs** par défaut ; s'il y en a un, il se voit bien avant d'expirer.
- **Aucun classement public** ni comparaison entre joueurs sans décision du propriétaire.
- **Son et vibration désactivés** par défaut.
- **Information cachée** : ce qu'un joueur voit de sa main n'est jamais montré aux autres, même brièvement (pas de flash à l'écran, pas de miniature partagée).

## 6. Accessibilité (rappel)

Contraste AA dans les deux thèmes, cibles ≥ 44 px, clavier complet, jamais la couleur seule pour une information de jeu, `prefers-reduced-motion`, annonces `aria-live` polies des événements importants (changement de tour, fin de partie).
