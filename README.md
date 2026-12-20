# jeux-front

Front Vue 3 de **Soirée jeux** (`https://soiree-jeux.kantin.eu`) : jouer à des jeux de société en ligne, en temps réel, entre proches, surtout sur téléphone. Le back (API JSON et serveur WebSocket, PHP) est dans le dépôt frère `jeux-back`.

Tout tourne dans **Docker** : rien à installer sur la machine, à part `docker compose` et `make`.

## Démarrer

Le back doit tourner (dans `../jeux-back` : `make start`). Puis, ici :

```
make install      # une fois : construit l'image et installe les dépendances
make start        # lance le front
```

Ouvre **http://localhost:18173**. Si le back ne répond pas, `make start` le dit en une ligne.

- `make stop` arrête le front (et seulement lui). `make help` liste toutes les commandes.
- Sur le faux serveur du back (`make mock` dans `jeux-back`, port 18082) : `make start-mock`.
- Une adresse de back différente : `BACK_URL=http://host.docker.internal:PORT make start`.

## Comment ça marche

- Le navigateur ne parle qu'à **une adresse** (`http://localhost:18173`) : le serveur de développement relaie `/api` (et `/ws`) vers le back (`BACK_URL` dans `.env`). Pas de CORS.
- Le port `18173` est propre à ce projet (jamais 5173, 80, 443, 8080, 8443). Le back utilise `18080` (API), `18082` (faux serveur) et `15432` (base).
- Deux joueurs sur le même ordinateur : un navigateur différent ou une fenêtre privée (l'identité d'un joueur est gardée dans son navigateur).

## Qualité

| Commande | Rôle |
| --- | --- |
| `make check` | avant chaque commit : lint, format, types, tests (seuil de couverture) |
| `make quality` | avant la PR : `check`, audit des dépendances, construction |
| `make e2e` | tests de bout en bout (Playwright, navigateurs dans Docker, faux back) |
| `make e2e-visual` | captures d'écran réelles dans `captures/` (à lire avant de conclure) |
| `make sh` | un shell dans le conteneur (pour `npm install <paquet>`) |

## Pour reprendre

Lire `CLAUDE.md`, `docs/adr/README.md`, `docs/roadmap.md`, `docs/principes-produit.md`. Les skills pour les agents sont dans `.claude/skills/` (à commencer par `jeux-demarrage`).
