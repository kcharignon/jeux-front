# JF-007 — Les écrans de « Dessine des mots »

**Type** : fonctionnalité. **Attend** : JB-015 à JB-017 (règles et direct de « Dessine des mots »), fusionnés (contrat figé au commit back `5f4be48`, déjà dans le front depuis JF-016). **Issue** : `kcharignon/jeux-front#7`. **Après** : JF-016 (lancer une partie) ; **avant** : JF-008 (reprise visible) et le prochain jeu.

## Contexte

JF-016 amène chacun sur `/salle/:code/jeu` avec un écran provisoire. Ce ticket le remplit : le front suit la partie en direct (`game.*`), montre le bon écran à chacun selon la phase et son rôle, et garde le mot secret. Tout le protocole est dans `api/realtime/protocole.md` §« Parties » (copie figée) : rien n'a été inventé.

## À faire (fait)

1. **Messages `game.*` lus et écrits** (`protocolePartie.ts`, `lecture.ts` pour les validateurs partagés avec `protocole.ts`). Chaque message est **reconstruit champ par champ** : un champ en trop est jeté, un message abîmé est ignoré (`null`), jamais appliqué à moitié. `protocole.test.ts` rejoue les exemples du back et abîme chaque champ un par un.
2. **Suivi de partie** (`suiviPartie.ts`, sans Vue, branché dans `SuiviSalle` : même connexion que la salle) :
   - `game.join {partieId}` dès qu'on est sur `/salle/:code/jeu`, **à chaque reconnexion** et après un trou (un `game.event` dont `index` n'est pas celui attendu) ; `game.leave` quand on quitte l'écran de jeu ; reprise **sans geste du joueur**.
   - `game.snapshot` **remplace** l'état ; `game.dessin` puis `game.event dessin.action {index, action}` alimentent le moteur de dessin (on n'ajoute que si `index` = nombre d'actions reçues, sinon `game.join`). Le nombre d'actions que le serveur annonce (`dessinCompte`) est vérifié : un écart refait un `game.join` (trois fois au plus, puis on se tait).
   - `tentative.resultat` (à son auteur seulement) et `joueur.a_trouve` sont **annoncés** en `aria-live`, sans le mot.
   - Refus : `ACTION_ILLEGALE`, `PAS_DEVINEUR`, `PARTIE_TERMINEE` en phrase courte sous le champ ; `PARTIE_INTROUVABLE` à l'envoi d'une action refait un `game.join`, et la partie est dite perdue (« Cette partie n'existe plus. », « Retour à la salle ») s'il n'y a plus rien à rejoindre.
   - Le dessinateur **voit son trait tout de suite** (écho local) ; les actions partent à 10 par seconde au plus ; un refus d'une action la retire et recale la feuille sur ce que le serveur a vraiment.
3. **Écrans** (`EcranJeu.vue` et `Partie*.vue`), selon `vue.phase` × `vue.role` :
   - **Choix** : le dessinateur touche l'un de trois mots (un seul envoi, même avec deux touchers) ; les autres lisent « {pseudo} choisit un mot… » et « Tu devines son dessin dans un instant. ».
   - **Dessin** : le dessinateur a le mot en titre (« Dessine : … »), la zone et les outils de JF-015 ; le devineur a « Trouve le mot. », le dessin en lecture, l'indice espacé (`_ _ - _`, lu « Le mot a 6 lettres. »), ses propositions en pastilles (« Pas ça » / « Trouvé »), un champ et « Proposer » (la touche Entrée aussi, le champ garde le focus) ; qui a trouvé n'a plus de champ (« Tu as trouvé le mot. Attends les autres. ») ; le spectateur (arrivé après le lancement) lit « Tu regardes la partie. » sans champ.
   - **Révélation** : « C'était : … », ce que chacun a gagné (`+84`) et son total, du plus haut au plus bas.
   - **Fin** : « La partie est finie. », le classement (rangs à égalité : 1, 2, 2), puis « Rejouer » / « Retour à la salle » de JF-016.
   - **En-tête** : retour à la salle (icône, « Retour à la salle » pour le lecteur d'écran), « Dessin 1 sur 2 », compte à rebours. **Pastilles de joueurs** : qui dessine et qui a trouvé se disent en mots, jamais par la couleur seule ; « (toi) » pour le lecteur d'écran.
4. **Compte à rebours réglé sur le serveur** (`CompteARebours.vue`, `role="timer"`) : `echeanceMs − heureServeurMs` du dernier instantané, jamais l'heure du téléphone ; à zéro on affiche « 0 s » et on **attend l'instantané** (le client ne change jamais de phase de lui-même). Cadre plein dans les cinq dernières secondes (en plus du chiffre).
5. **Le mot est secret** : il n'est ni dans le DOM, ni dans les journaux, ni dans les messages d'un devineur ou d'un spectateur **avant la révélation**. Les composants ne le montrent que si la vue le donne (`vue.mot`), et le lecteur de messages (`lireVue`) **ne garde le mot que là où le protocole le promet** (au dessinateur pendant `dessin`, à tous à la `revelation`) et les trois propositions qu'au dessinateur pendant le `choix` : un serveur fautif qui les enverrait ailleurs ne les ferait pas entrer dans l'état. Tests : composants (DOM), intégration (`serveur.recuPar`, ce que le faux serveur a envoyé à chaque joueur), e2e (page + console + trames) **et** e2e contre le vrai back (trames reçues par le navigateur, via `page.on('websocket')`).
6. **Textes** (`fr.ts`, bloc `partie`) au tutoiement, ≤ 15 mots par phrase, sans « ! » (test de voix). Le contrat dit « manche », les joueurs disent « dessin ».
7. **Faux serveur étendu** (`tests/faux-temps-reel.ts`, `tests/faux-jeu.ts`) : `game.join/leave/action`, instantanés par rôle, `game.dessin` à la reprise, `avancerPartie`, `terminerPartie`, horloge décalable, et `recuPar` (ce que chaque joueur a reçu). Le faux moteur est vérifié contre les schémas du back (`faux-serveurs.test.ts`).

## Preuves

- **Unitaires** : `suiviPartie.test.ts` (reprise, trous, refus, file de dessin, cas limites), `protocole.test.ts`, `jeu/partie.test.ts`, `composants/partie.test.ts` (**une phase × un rôle** par test, plus compte à rebours, pastilles, revelation, classement), `temps-reel/partie-direct.test.ts` (parcours complets avec routeur, cache et faux serveur : lancer, deviner, révélation, fin, horloge décalée, secret du mot, spectateur, coupure, trou, partie perdue).
- **Bout en bout** (`e2e/dessine-des-mots.spec.ts`, 360 × 640) : un tour entier à deux navigateurs (choisir, dessiner, deviner, révéler, dessin suivant, fin) ; clavier ouvert simulé (360 × 360) : champ et « Proposer » entièrement visibles ; spectateur en retard ; rechargement et coupure ; horloge du téléphone une heure en avance. Sans débordement horizontal, axe sans violation (clair et sombre) à chaque phase.
- **Contre le vrai back** (`make e2e-reel`, `e2e/reel.spec.ts`) : deux navigateurs, le back décide qui dessine, le dessinateur touche un mot, trace un trait qui arrive chez l'autre, qui propose un mot faux puis le bon et passe à la révélation (le back n'attend pas la fin du temps quand tous ont trouvé) ; les trames reçues par le devineur ne contiennent ni le mot ni les trois propositions.
- **Captures lues** (`captures/jeu-*`, 360 × 640 et 1280 × 800, clair et sombre) : choix (dessinateur, attente), dessin (dessinateur, devineur avec une tentative, spectateur), « a trouvé » des deux côtés, révélation, fin (attente, hôte, invité).
- `make quality`, `make e2e`, `make e2e-reel`, `make audit`, `make api-verify` verts ; seuils de couverture non baissés.

## Points d'attention (pour le back et pour la relecture)

- **`seq` partagé** : un `tentative.resultat` et un `joueur.a_trouve` peuvent porter le même `seq` (la tentative gagnante les produit ensemble). Le front ne dédoublonne pas par `seq` pour ces deux-là ; si le contrat devait promettre un `seq` unique par événement, il faudrait le dire dans le protocole.
- **Le dessinateur peut être en avance sur `dessinCompte`** : il voit son trait avant que le serveur ne l'ait compté (écho local). Le front tolère cette avance et ne redemande un `game.join` que si le serveur annonce **plus** que ce qu'on a ou **autre chose**.
- **Pas de « ! »** : le test de voix interdit le point d'exclamation, donc « {pseudo} a trouvé. » et non « a trouvé ! ».
- **Clavier réel** : un navigateur sans écran n'en a pas. On simule la hauteur qu'il laisse (360 × 360) ; `h-dvh` sur iOS avec le vrai clavier **n'a pas été vérifié**.
- **Classement perdu au rechargement** après `partie.terminee` : la salle est libre, il n'y a plus de partie à rejoindre, la page revient à la salle. Le classement n'existe que pour qui était sur l'écran de fin.
- **Limite de débit** : lancer `make e2e-reel` en boucle crée plus de 30 joueurs par minute depuis la même adresse et déclenche le `429` du back (`creation_joueur`). Un seul passage tient largement.

## Hors périmètre

Le choix du jeu à la création de la salle ; l'aide « Comment on joue ? » ; un son ou une vibration ; montrer le dessin final à la révélation ; le deuxième plateau (JF-011) ; l'abandon d'un joueur en cours de partie côté interface (le back le gère, le front n'a pas de geste dédié).
