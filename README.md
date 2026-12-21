# jeux-front

Front Vue 3 de **Soirée jeux** (`https://soiree-jeux.kantin.eu`) : jouer à des jeux de société en ligne, en temps réel, entre proches, surtout sur téléphone. Le back (API JSON et serveur WebSocket, PHP) est dans le dépôt frère `jeux-back`.

Tout tourne dans **Docker** : rien à installer sur la machine, à part `docker compose` et `make`.

## Tester le jeu en local (à plusieurs joueurs)

But : jouer à « Dessine des mots » **sur ton ordinateur**, à trois, comme le feront tes proches, pour voir si tout marche. Compte une quinzaine de minutes la première fois, deux minutes ensuite.

**Les mots utilisés ici**

- **Docker** : un programme qui fait tourner le site dans des « boîtes » isolées (des _conteneurs_), sans rien installer d'autre sur ta machine. Il doit être **ouvert** (l'icône de la baleine).
- **`make`** : un raccourci. `make start` lance, d'un seul mot, une série de commandes écrites dans le fichier `Makefile`.
- **Le back** : la partie invisible du site. Elle garde les salles, les joueurs et les scores. **Le front** : la partie que tu vois et touches dans le navigateur.
- **Le serveur temps réel** : le petit programme du back qui **pousse** à chacun, tout de suite, ce qui se passe (un trait de dessin, « Bob a trouvé ») sans recharger la page. Sans lui, le jeu ne marche pas.
- **Un port** : un numéro de « porte » de ton ordinateur (`18173` dans l'adresse). `localhost` veut dire « cet ordinateur ».
- **Un terminal** : la fenêtre où l'on tape les commandes (ici, celle de WSL).

### Étape 1 — Démarrer le back

Dans un terminal, depuis le dossier `jeux-back` :

```
make install     # une seule fois : prépare l'image et les dépendances (quelques minutes)
make start       # lance l'API et la base de données
```

**Ce qui doit s'afficher** : Docker liste ses conteneurs (`database`, `php`…) avec « Started » puis « Healthy », et la commande rend la main sans message rouge. Pour vérifier : `curl -i http://localhost:18080/api/v1/health` doit répondre `HTTP/1.1 204 No Content`.

### Étape 2 — Démarrer le serveur temps réel

Toujours dans `jeux-back` :

```
make realtime
```

**Ce qui doit s'afficher** : `Temps réel prêt : ws://localhost:18081/ws`. Pour vérifier : `curl -i http://localhost:18081/sante` répond `HTTP/1.1 204 No Content`.

### Étape 3 — Démarrer le front

Dans un autre terminal (ou le même), depuis le dossier `jeux-front` :

```
make install     # une seule fois
make start
```

**Ce qui doit s'afficher** : `Back joint sur http://host.docker.internal:18080 (HTTP 204).` puis `Front prêt : http://localhost:18173`. Si tu lis `ATTENTION : le back ne répond pas`, reviens à l'étape 1.

### Étape 4 — Ouvrir trois joueurs

Chaque joueur est reconnu grâce à un **identifiant que le navigateur garde pour chaque adresse de site**. Deux fenêtres ordinaires du **même navigateur, à la même adresse**, partagent cet identifiant : elles seraient **le même joueur**, et tu ne verrais jamais « l'autre » arriver. Il faut donc trois « mémoires » séparées. **Un seul navigateur suffit** :

| Joueur | Fenêtre | Adresse à ouvrir |
| --- | --- | --- |
| 1 (il créera la salle) | fenêtre normale | **http://localhost:18173** |
| 2 | fenêtre normale (un autre onglet) | **http://127.0.0.1:18173** |
| 3 | **une** fenêtre privée (Ctrl+Maj+N dans Chrome et Edge, Ctrl+Maj+P dans Firefox) | **http://localhost:18173** |

Pourquoi ça marche : pour le navigateur, `localhost` et `127.0.0.1` sont **deux sites différents** (même s'ils mènent au même ordinateur), donc deux mémoires différentes ; et une fenêtre privée a la sienne, vide. Les deux adresses sont acceptées par le serveur temps réel de développement.

Ce qui **ne marche pas** : deux fenêtres privées du même navigateur (elles partagent leur mémoire, dans Chrome, Edge et Firefox : une seule fenêtre privée par navigateur) ; deux onglets à la même adresse.

Autres façons d'avoir trois joueurs : **trois profils** (dans Chrome ou Edge : l'icône de ton profil en haut à droite, puis « Ajouter »), ou **trois navigateurs différents** (Chrome, Edge, Firefox).

### Étape 5 — Créer la salle, inviter les deux autres

1. **Joueur 1** : tape un pseudo, puis « Continuer », puis « Créer une salle ». Le code de la salle (6 caractères) s'affiche.
2. Touche le bouton rond à droite du code (l'icône « deux rectangles ») : « Code copié ». Tu peux aussi « Inviter » pour copier le **lien**.
3. **Joueurs 2 et 3** : colle le **lien** dans la barre d'adresse de leur navigateur, tape un pseudo, « Rejoindre la salle ». (Ou, depuis l'accueil, colle le code dans « Code de la salle » puis « Rejoindre ».)

**Ce que tu dois voir** : « 3 joueurs sur 8 » chez tout le monde, en quelques secondes, **sans recharger**. Les deux invités lisent « L'hôte va lancer la partie. ».

### Étape 6 — Lancer et jouer

1. Le joueur 1 (l'**hôte**, celui qui a créé la salle) touche « Lancer Dessine des mots ». Le bouton ne s'allume qu'à partir de deux joueurs.
2. Tout le monde passe à l'écran de jeu. **Un joueur par dessin** : celui qui dessine choisit l'un des trois mots (15 secondes), puis dessine (30 secondes) ; les deux autres cherchent et tapent leurs propositions.
3. Quand tous ont trouvé, ou quand le temps est fini, le mot et les points s'affichent 6 secondes, puis le dessin suivant commence. Avec trois joueurs, il y a **trois dessins**, puis le **classement**.
4. L'hôte peut « Rejouer ». Les autres lisent « L'hôte peut relancer une partie. ».

**À essayer aussi** : couper le Wi-Fi d'un joueur, puis le rallumer (le site vérifie la ligne toutes les 25 secondes : « On te reconnecte… » peut mettre une trentaine de secondes à apparaître ; au retour du réseau, le dessin et les propositions reviennent tout seuls) ; recharger la page d'un joueur en pleine partie (il revient au même endroit) ; changer son pseudo en touchant sa propre ligne dans la salle.

### Quand ça ne marche pas

| Ce que tu vois | Ce qui se passe | Quoi faire |
| --- | --- | --- |
| `port is already allocated` | un autre programme tient ce port | choisis un autre port : `FRONT_PORT=18190 make start` (front) ou `API_PORT=18090 make start` (back). **N'arrête jamais** un conteneur qui n'est pas de ce projet. |
| « On te reconnecte… » qui ne part pas | le **serveur temps réel** n'est pas démarré (`make stop` dans `jeux-back` l'arrête aussi) | dans `jeux-back` : `make realtime` |
| `ATTENTION : le back ne répond pas` | le back n'est pas démarré | dans `jeux-back` : `make start` |
| « Beaucoup de monde arrive en même temps. » | le back limite le débit : 30 nouveaux joueurs par minute et 10 salles par 10 minutes, depuis une même adresse (essais automatiques compris) | attends le délai affiché (« Réessaie dans … ») puis touche « Réessayer » |
| Deux « joueurs » sont en fait le même | ils partagent un navigateur (ou une fenêtre privée) | voir l'étape 4 |
| Page blanche | le front n'est pas démarré | dans `jeux-front` : `make start` |

Pour tout arrêter : `make stop` dans chaque dossier (il n'arrête que les conteneurs de ce projet). Les salles et les joueurs de l'essai disparaissent d'eux-mêmes au bout de 8 heures.

### Les raccourcis

- **Changer de pseudo** : touche ta propre ligne dans la salle (ou « Changer de pseudo » sur l'accueil) ; les autres voient le nouveau nom, à la même place, en quelques secondes.
- **Copier le code** : si le navigateur refuse la copie, le code apparaît dans un champ qui se sélectionne pour le copier à la main.
- **Sans temps réel** : sur le faux serveur du back (`make mock` dans `jeux-back`, port 18082), `make start-mock` ; il ne fait pas de temps réel, donc pas de jeu.
- **Une autre adresse** : `BACK_URL=http://host.docker.internal:PORT make start` (API), `REALTIME_URL=http://host.docker.internal:PORT make start` (temps réel).
- **L'essai automatique** : `make e2e-reel` joue ce parcours tout seul, à trois navigateurs, contre le vrai back (une minute). `make e2e-reel-captures` le refait en prenant des captures d'écran dans `captures/essai-*` (à lire avant de conclure). Ne le lance pas en boucle : il crée beaucoup de joueurs et touche la limite de débit ci-dessus.

## Comment ça marche

- Le navigateur ne parle qu'à **une adresse** (`http://localhost:18173`) : le serveur de développement relaie `/api` vers le back (`BACK_URL` dans `.env`) et `/ws` vers son serveur temps réel (`REALTIME_URL`). Pas de CORS.
- Le **moteur de dessin** (grille, crayon, formes, pot de peinture, annuler) est un module pur, `src/fonctionnalites/dessin/` : ses règles sont dans [`docs/dessin.md`](docs/dessin.md), ses vecteurs d'essai partagés avec le back dans `docs/dessin-vecteurs.json` (`make dessin-vecteurs` les régénère après un changement voulu).
- L'**interface de dessin** (`src/composants/ZoneDessin.vue` : zone, barre d'outils, mode dessinateur et lecture seule) ne parle pas au réseau : elle reçoit les actions et émet celles du dessinateur (contrat : [`docs/dessin.md`](docs/dessin.md) §12). Pour l'essayer sans salle : `http://localhost:18173/design/dessin`.
- Le port `18173` est propre à ce projet (jamais 5173, 80, 443, 8080, 8443). Le back utilise `18080` (API), `18081` (temps réel), `18082` (faux serveur) et `15432` (base).
- Deux joueurs sur le même ordinateur : un navigateur différent ou une fenêtre privée (l'identité d'un joueur est gardée dans son navigateur).

## Qualité

| Commande | Rôle |
| --- | --- |
| `make check` | avant chaque commit : lint, format, types, tests (seuil de couverture) |
| `make quality` | avant la PR : `check`, audit des dépendances, construction |
| `make e2e` | tests de bout en bout (Playwright, navigateurs dans Docker, faux back) |
| `make e2e-reel` | le parcours complet contre le **vrai** back, dont une partie à trois navigateurs (lance avant : `make start` puis `make realtime` dans `jeux-back`) |
| `make e2e-reel-captures` | la partie à trois contre le vrai back, avec des captures dans `captures/essai-*` (à lire) |
| `make e2e-visual` | captures d'écran réelles dans `captures/` (à lire avant de conclure) |
| `make sh` | un shell dans le conteneur (pour `npm install <paquet>`) |

## Pour reprendre

Lire `CLAUDE.md`, `docs/adr/README.md`, `docs/roadmap.md`, `docs/principes-produit.md`. Les skills pour les agents sont dans `.claude/skills/` (à commencer par `jeux-demarrage`).
