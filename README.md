# jeux-front

Front Vue 3 de **Soirée jeux** (`https://soiree-jeux.kantin.eu`) : jouer à des jeux de société en ligne, en temps réel, entre proches, surtout sur téléphone. Le back (API JSON et serveur WebSocket, PHP) est dans le dépôt frère `jeux-back`.

Tout tourne dans **Docker** : rien à installer sur la machine, à part `docker compose` et `make`.

## Démarrer (tester le parcours en local)

**Trois commandes**, puis une adresse :

```
(cd ../jeux-back && make start)   # 1. le back (il prépare aussi la base)
make install                      # 2. ici, une fois : construit l'image, installe les dépendances
make start                        # 3. ici : lance le front (dit en une ligne si le back ne répond pas)
```

Puis ouvre **http://localhost:18173** : choisis un pseudo, crée une salle, copie ou partage le lien.

**Jouer à deux** : ouvre le lien d'invitation dans **une fenêtre privée** ou **un autre navigateur** (un navigateur = un joueur : l'identité est gardée dans le navigateur). Le premier joueur voit arriver le second en quelques secondes.

**Changer de pseudo** : touche ta propre ligne dans la salle (ou « Changer de pseudo » sur l'accueil) ; les autres voient le nouveau nom, à la même place, en quelques secondes.

**Copier le code** : dans la salle, le bouton rond à droite du code (l'icône « deux rectangles ») copie le code ; « Code copié » s'affiche et l'icône passe en coche. Si le navigateur refuse, le code apparaît dans un champ qui se sélectionne pour le copier à la main.

- `make stop` arrête le front (et seulement lui). `make help` liste toutes les commandes.
- Sur le faux serveur du back (`make mock` dans `jeux-back`, port 18082) : `make start-mock`. Il ne fait pas de temps réel : la salle y est lue toutes les 3 secondes.
- La salle en direct (arrivées, départs, présence) demande le **serveur temps réel** du back : `make realtime` dans `jeux-back` (port 18081). Une autre adresse : `REALTIME_URL=http://host.docker.internal:PORT make start`.
- Une adresse de back différente : `BACK_URL=http://host.docker.internal:PORT make start`.
- Parcours complet automatique contre le vrai back (deux, trois navigateurs) : `make e2e-reel`.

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
| `make e2e-reel` | le parcours complet contre le **vrai** back (le lance avant : `make start` dans `jeux-back`) |
| `make e2e-visual` | captures d'écran réelles dans `captures/` (à lire avant de conclure) |
| `make sh` | un shell dans le conteneur (pour `npm install <paquet>`) |

## Pour reprendre

Lire `CLAUDE.md`, `docs/adr/README.md`, `docs/roadmap.md`, `docs/principes-produit.md`. Les skills pour les agents sont dans `.claude/skills/` (à commencer par `jeux-demarrage`).
