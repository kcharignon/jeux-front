# Feuille de route de `jeux-front`

Suivi vivant. Cadrage du 2026-12-19. **À lire par tout agent qui reprend le projet**, dans cet ordre : `CLAUDE.md`, `docs/adr/README.md`, ce fichier, `docs/principes-produit.md`, puis le ticket en cours dans `docs/tickets/`.

Règles : un ticket = une branche = une PR ; on coche ici dans la même PR ; un bug vu en passant est noté sous « Hors périmètre » ; **le front suit le back par le contrat** : un ticket `JF` qui a besoin d'un message ou d'une route attend que le ticket `JB` correspondant soit **fusionné**, puis fige le contrat (`make api-update ref=<sha>`). Le back a sa feuille de route (`../jeux-back/docs/roadmap.md`).

## Ordre d'exécution

| Ticket | Titre | Attend (back) | État |
|---|---|---|---|
| JF-000 | Cadrage : valider les ADR du front avec le propriétaire (en même temps que JB-001 du back) | JB-001 | à faire |
| [JF-001](tickets/JF-001-squelette-docker-qualite-ci.md) | Squelette : Vue, Vite, TypeScript strict, Docker, `make`, qualité, CI | — | fait (2026-12-20, branche `feat/jf-001-squelette`) |
| [JF-002](tickets/JF-002-contrat-fige-et-client-genere.md) | Contrat figé, client REST et types du protocole générés, `api-verify` en CI | JB-003, JB-004 | REST fait (2026-12-20, branche `feat/jf-002-contrat-fige`) ; protocole WebSocket reporté à JF-007 |
| JF-003 | Design : jetons clair et sombre, composants `Ui*`, page `/design`, test de voix, textes `fr.ts` | JF-001 | en grande partie fait (2026-12-20, branche `feat/identite-visuelle`, ADR 0009) ; reste le test de voix |
| [JF-004](tickets/JF-004-session-joueur-par-uuid.md) | Session du joueur : pseudo, uuid en `localStorage`, garde de routes, `401`, stockage vérifié (ADR 0003) | JB-005 (identité par uuid) | fait (2026-12-20, branche `feat/jf-004-session-uuid`) |
| [JF-005](tickets/JF-005-salle-creer-rejoindre-quitter.md) | Salle : créer, rejoindre par code ou lien, quitter, liste des joueurs (REST, lecture régulière en attendant JF-006) | JB-006 (salle) | fait (2026-12-20, branche `feat/jf-005-salles`) |
| [JF-006](tickets/JF-006-client-temps-reel.md) | Client temps réel : machine d'états, ticket, `hello`, reprise, faux serveur de test, salle en direct (pastilles, bandeau de reconnexion), écran de jeu provisoire | JB-007, JB-008 | fait (2026-12-20, branche `feat/jf-006-client-temps-reel`) |
| [JF-016](tickets/JF-016-lancer-une-partie.md) | Lancer une partie depuis la salle : catalogue des jeux, « Lancer … » de l'hôte, partie en cours, « Rejouer » et retour à la salle | JB-008, JB-017 | fait (2026-12-21, branche `feat/jf-016-lancer-une-partie`) |
| [JF-007](tickets/JF-007-ecrans-du-jeu.md) | Les écrans de « Dessine des mots » : messages `game.*`, suivi et reprise de la partie, choix, dessin (dessinateur, devineur, spectateur), révélation, fin, compte à rebours réglé sur le serveur, mot secret, annonces `aria-live` | JB-015 à JB-017 | fait (2026-12-21, branche `feat/jf-007-ecrans-du-jeu`) ; l'aide « Comment on joue ? » reste à faire |
| [JF-017](tickets/JF-017-essai-complet.md) | Essai complet de « Dessine des mots » contre le vrai back (trois navigateurs, coupure et reprise, aucune fuite du mot), test instable corrigé, README « Tester le jeu en local » | JB-017, JF-007 | fait (2026-12-21, branche `feat/jf-017-essai-complet`) |
| JF-008 | Reprise visible : bandeau « On te reconnecte… » (fait en JF-006 pour la salle), coupure réseau en bout en bout, WebKit | JB-009 | en partie fait (JF-006) |
| JF-009 | Installable (manifeste, icônes, service worker statique seulement), mise à jour sans recharger une partie | JF-001 | à faire |
| JF-010 | Livraison : image statique, release, déploiement par le back, CSP et en-têtes vérifiés | JB-010 | à faire |
| JF-011 | Deuxième plateau à information cachée (main privée) | JB-011 | à faire |
| [JF-012](tickets/JF-012-changer-de-pseudo.md) | Changer de pseudo, même dans une salle (dialogue, liste sans pseudo comme clé, annonces) | JB-013 | fait (2026-12-20, branche `feat/jf-012-changer-pseudo`) |
| [JF-013](tickets/JF-013-copier-le-code.md) | Copier le code de la salle (bouton rond, icône « deux rectangles », « Code copié », secours à la main) | — | fait (2026-12-20, branche `feat/jf-013-copier-le-code`) |
| [JF-014](tickets/JF-014-moteur-de-dessin.md) | Moteur de dessin déterministe (grille, crayon, formes, pot de peinture, annuler), vecteurs d'essai, empreintes identiques dans trois navigateurs | — | fait (2026-12-20, branche `feat/jf-014-moteur-de-dessin`) |
| [JF-015](tickets/JF-015-interface-de-dessin.md) | Interface de dessin (zone, barre d'outils, 16 couleurs, épaisseurs, pot, annuler), mode dessinateur et lecture seule, atelier `/design/dessin` | JF-014 | fait (2026-12-20, branche `feat/jf-015-interface-de-dessin`) |

## Décisions par défaut du 2026-12-20 (à confirmer par le propriétaire, réversibles)

Prises pour livrer vite un parcours jouable ; chacune est une ligne à changer.

- **Langue du code** : français sans accent, sauf termes techniques (`View`, `Store`, `router`, `props`, `composable`…) ; noms du contrat tels quels (CLAUDE.md, ADR 0002).
- **Quitter une salle** : une question courte à deux boutons avant d'appeler le back (« Quitter la salle ? » : **Quitter** / **Rester**).
- **Heure de fermeture** : affichée discrètement dans la salle, « Salle ouverte jusqu'à 22 h 30 » (depuis `expireLe`).
- **Un navigateur = un joueur** ; pas de gestion des joueurs fantômes (question ouverte côté back).
- **Pas de compte. Changer de pseudo : oui, à tout moment** (décision du propriétaire du 2026-12-20, elle remplace « pas de Changer de pseudo après coup » : ticket JF-012). Un pseudo pris à l’arrivée se corrige dans la salle visée.
- **Copier le code** (décision du propriétaire du 2026-12-20, ticket JF-013) : le code de la salle se copie d'un geste avec le bouton rond à icône « deux rectangles » à côté du code ; « Inviter » reste le seul bouton principal.
- **Lien d'invitation** : texte neutre « Tu es invité dans la salle K7M2QX » (l'aperçu public du back est reporté).

## Hors périmètre (noté, non traité)

Comptes avec e-mail, historique et classements, chat, notifications push, application native.

Notés au cadrage de JF-004 / JF-005 (2026-12-19), non traités, avec ce qui les débloquerait :

- **Renommer un joueur** : possible depuis JB-013 (`PUT /api/v1/moi/pseudo`, tout ou rien entre le joueur et sa salle) ; le front l’a branché dans JF-012. Un pseudo pris à l’arrivée se corrige toujours en rappelant `rejoindre` avec `{pseudo}` (même uuid).
- **Aperçu d'une salle avant de la rejoindre** (« Léa t'invite », salle pleine ou fermée détectée avant de taper un pseudo) : reporté par le back, ajout compatible plus tard (`GET /api/v1/salles/{code}/apercu` demandé). D'ici là : « Tu es invité dans la salle {code}. »
- **Retrouver sa place depuis un autre navigateur ou un autre appareil** : l'identité vit dans le navigateur (ADR 0003). Hors décision du propriétaire.
- **Deux joueurs sur un même navigateur** (même `localStorage`) : fenêtre privée ou autre navigateur ; à noter dans le `README` au premier écran branché.
- **Choix du jeu à la création de la salle** : à faire avec le deuxième jeu (JF-011) ; il se fond dans « Créer une salle » pour ne pas ajouter de geste.
- **Expulser un joueur**, renommer une salle, prolonger la durée de vie d'une salle.

## Définition de « terminé » d'un ticket

Voir le skill `/jeux-front-dev` (Definition of Done) : `make check` et `make quality` verts, test composant + (si nécessaire) bout en bout, **captures lues** (mobile et bureau, clair et sombre), textes dans `fr.ts` conformes à `docs/principes-produit.md`, PR décrite.
