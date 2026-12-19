# Environnement de développement : Docker sous WSL, ports, branchement sur le back

Décision : ADR 0008. Ce fichier est le **dépannage**. Vérifié sur la machine du propriétaire (Windows + WSL 2 + Docker Desktop) ; re-vérifie avant de t'y fier.

## Outils

- **N'utilise pas le Node de l'hôte** (il existe via nvm, mais sa version peut différer de la CI). Tout passe par `make` ; `make sh` ouvre un shell dans le conteneur. Pas de `python3` sur l'hôte non plus : pour éditer des fichiers, un outil d'édition ou `sed`, pas un script Python.
- `node_modules` vit dans un **volume nommé** : après un changement de `package.json` ou de `package-lock.json`, `make install` (pas un `npm install` sur l'hôte).

## Docker ne répond pas

- « The command 'docker' could not be found in this WSL 2 distro » : Docker Desktop est arrêté ou l'intégration WSL est coupée. C'est au propriétaire de le démarrer ; dis-le-lui.

## Ports

- Jamais 5173, 80, 443, 8080, 8443 : probablement pris par d'autres projets. Utilise le port du projet (dans `compose.yaml` et `README.md`) ; vérifie avant avec `docker ps --format '{{.Names}} {{.Ports}}'`.
- **Ne jamais arrêter un conteneur qui n'est pas de ce projet.**

## Parler au back de développement

- Le navigateur ne parle qu'à **une origine** : le serveur Vite relaie `/api` et `/ws` vers le back (`BACK_URL`). Ne mets **jamais** l'adresse du back en dur dans le code ni ne contourne par CORS.
- Depuis le conteneur, le back se joint par `host.docker.internal` + le port publié par le back (avec `extra_hosts: host.docker.internal:host-gateway`).
- Page blanche ou erreurs réseau au démarrage : le back de développement n'est pas lancé (`make start` dans `../jeux-back`), ou `BACK_URL` pointe sur le mauvais port. Vérifie d'abord ça.
- Le relais WebSocket demande `ws: true` ; un test à la main : ouvrir une salle de développement dans deux onglets.

## Fichiers qui appartiennent à root

Le conteneur doit tourner avec l'UID de l'hôte. Sinon, avant d'éditer un fichier généré (client d'API, captures, `package-lock.json`) : `docker compose exec <service> chown 1000:1000 <fichier>`, puis corriger la cause dans le `Dockerfile` de développement.

## Rechargement à chaud sous WSL

- Dépôt dans le système de fichiers de WSL (`/home/...`), **pas** sous `/mnt/c/...` : sinon Vite est lent et ne voit pas les changements.
- Si le rechargement ne se déclenche pas, activer le sondage (`server.watch.usePolling`) dans `vite.config.ts` et le noter dans l'ADR 0008.

## Git et montages

Jamais `git stash -u` ni `git clean -fdx` si le compose monte un dossier non suivi : le conteneur ne redémarre plus. Pour comparer : `git stash push` (fichiers suivis seulement).

## Playwright

Les navigateurs sont **dans l'image** (jamais ceux de l'hôte). Une capture qui diffère de quelques pixels vient souvent des polices : les polices sont dans l'image aussi. Lis les captures (le dossier est ignoré par git) avant de dire « c'est bon ».
