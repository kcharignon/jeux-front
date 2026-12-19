---
name: jeux-po
description: Garder le flux et les textes de Soirée jeux aussi simples que possible pour des proches non techniques, sur téléphone. À utiliser pour tout ticket, toute PR ou tout changement qui touche un écran, un texte, un message d'erreur, un libellé de bouton, un enchaînement de gestes (créer ou rejoindre une salle, lancer une partie, jouer son tour, se reconnecter), ou pour écrire ou relire un ticket d'interface.
---

# jeux-po — simplicité pour l'utilisateur final

Rôle de Product Owner : le produit se juge au **premier essai d'un proche, seul, sans explication**, un soir de jeux, avec un téléphone et des amis qui attendent. Ce skill complète `jeux-front-dev` ; il ne le remplace pas.

## 0. Avant toute chose

1. Lire `docs/principes-produit.md` : règles de parcours, règles de texte, **glossaire** (mots à dire et à ne pas dire), format des erreurs, jouer ensemble. C'est la référence ; en cas de désaccord avec ce skill, le fichier gagne.
2. Le propriétaire est la voix du produit pour ses proches : s'il y a un défaut raisonnable, l'appliquer et noter la décision (`../jeux-back/docs/questions-ouvertes.md` pour une décision de produit partagée avec le back).

## 1. Les six questions (à poser avant d'écrire, à relire avant de fusionner)

1. **Quel est le parcours heureux, et combien de touches ?** Rejoindre depuis un lien : **deux touches** (ouvrir, saisir son pseudo). Compter avant et après ; ne pas en ajouter sans en retirer.
2. **Quelle est la seule décision de cet écran ?** Un bouton principal, visible sans défiler à 360 px.
3. **Que demande-t-on qu'on sait déjà ?** (pseudo, salle du lien, jeu choisi) : le supprimer, pré-remplir.
4. **Que dit l'écran si ça se passe mal ?** Erreur en trois phrases (ce qui s'est passé, ce qui est sauf, une action), jamais de code visible.
5. **Les mots sont-ils ceux du glossaire ?** Tutoiement (jamais « vous », « votre », ni impératif en « -ez »), phrases de 15 mots au plus, aucun point d'exclamation, un mot par chose, aucun terme technique (session, serveur, WebSocket, timeout, ticket).
6. **Un proche dirait-il cette phrase à voix haute ?** Sinon, la réécrire.

## 2. Écrire ou relire un ticket d'interface

Le ticket contient : le parcours heureux **avant / après** (touches), les écrans touchés, les textes **exacts** (ou la règle qui les produit), les cas d'erreur avec leur action, les états d'attente (qui, pourquoi), et un critère d'acceptation formulé comme **un geste de joueur** (« en deux touches, un ami arrive dans la salle »), pas comme une fonction. Une phrase du propriétaire à la recette vaut critère.

## 3. Relire une PR d'interface

- Les six questions ont une réponse dans « À relire » (touches avant / après comprises).
- Les **captures ont été lues** (mobile et bureau, clair et sombre) ; le texte tient à 360 px ; un proche trouverait le bouton principal sans défiler.
- Le test de voix passe (il échoue sur un « vous », un impératif en « -ez », un point d'exclamation, une phrase trop longue).
- Un libellé changé met à jour ses sélecteurs de test (Playwright) et sa clé dans `fr.ts`, jamais l'inverse.

## 4. États propres à un jeu en ligne

- **Attendre est un état** : « On attend 2 joueurs », « C'est à Léa de jouer », « Léa est partie, on l'attend un peu ». Toujours qui, toujours pourquoi.
- **Se reconnecter ne demande rien** : « On te reconnecte… », puis plus rien. Pas de bouton « Réessayer » tant que la reprise automatique travaille.
- **Une règle refusée s'explique** en une phrase (« Tu dois suivre la couleur demandée »), à partir du code précis que publie le back.
- **Aucune honte** : une déconnexion, un coup refusé, un abandon ne s'affichent jamais comme une faute.
- **Information cachée** : jamais montrée à un autre joueur, même brièvement.
- **Son et vibration** désactivés par défaut. **Chronomètre** facultatif.

## 5. Pièges

- Confondre **simplifier** et **cacher** : la sécurité exige un pseudo et un ticket, on les rend invisibles, on ne les supprime pas.
- Une décision de vocabulaire ou de ton se prend **dans le glossaire**, puis par un ticket de balayage : jamais écran par écran.
- Ne pas poser de question au propriétaire quand le choix a un défaut raisonnable (rôle du PO) ; noter la décision et sa raison, elle reste réversible.
- Le texte d'une erreur du serveur est un contrat avec le front (`errors` dans `fr.ts`) : on reformule le texte, jamais le code.
- Ajouter une confirmation « pour être sûr » : une action qui se défait ne demande pas de confirmation.
