# 0008 — Environnement de développement Docker et branchement sur le back

- **Statut** : Proposed (le premier agent la fait valider ; à jouer avec le ticket JF-001)
- **Date** : 2026-12-19
- **Liens** : [0001](0001-stack-du-front.md), [0003](0003-session-du-front.md), [0004](0004-client-temps-reel.md), [0006](0006-deploiement-par-release.md), [0007](0007-pyramide-de-tests.md), `.claude/skills/jeux-front-dev/references/environnement-dev.md`

## Contexte

L'ADR 0001 dit « tout tourne dans Docker » sans dire comment. Or le front de développement doit **parler au back de développement** (un autre dépôt, un autre `compose`), en HTTP et en WebSocket, avec l'uuid du joueur envoyé en `Authorization: Bearer` (ADR 0003). Faits de la machine du propriétaire (2026-12-19, à re-vérifier) : Windows + WSL 2 + Docker Desktop (l'intégration WSL peut être coupée) ; Node est présent via nvm mais **on ne s'en sert pas** ; des ports courants (80, 443, 8080, 8443, 5173) sont probablement pris par d'autres projets.

## Décision

1. **Tout passe par `make` et Docker** : `install`, `start`, `stop`, `sh`, `check`, `quality`, `e2e`, `api-update`. Le Node de l'hôte n'est jamais utilisé : même version partout (`.nvmrc` = image Docker = CI, ADR 0001 point 6).
2. **Service de développement** : une image Node (dernière LTS, tag complet), le dépôt monté en volume, **`node_modules` dans un volume nommé** (pas sur le montage : lenteur sous WSL et binaires natifs d'une autre plateforme), utilisateur non-root avec l'UID de l'hôte (sinon les fichiers générés appartiennent à `root` : `chown` avant d'éditer).
3. **Serveur de développement Vite** : écoute `0.0.0.0` dans le conteneur ; **port haut propre à ce projet** (jamais 5173, 80, 443, 8080, 8443), lu dans le `compose.yaml` et le `README.md` ; rechargement à chaud vérifié sous WSL (si les changements ne sont pas vus : sondage du système de fichiers activé, noté dans `vite.config.ts`).
4. **Branchement sur le back de développement par un proxy Vite, jamais par une URL en dur** : `/api` est relayé vers le back de développement (`BACK_URL`) et le chemin WebSocket (`/ws`, `ws: true`) vers **son serveur temps réel**, un second processus du back sur un autre port (`REALTIME_URL`, 18081, mis à jour au JF-006). Le navigateur ne parle donc **qu'à une origine** : pas de CORS en développement (donc aucune requête de pré-vérification `OPTIONS` due à l'en-tête `Authorization`), l'uuid du joueur est en `localStorage` de cette origine comme en production (ADR 0003). Le conteneur joint le back par `host.docker.internal` (ajouter `extra_hosts: ["host.docker.internal:host-gateway"]`, utile hors Docker Desktop) vers le **port publié par le back** ; l'adresse cible est une variable (`BACK_URL`, valeur par défaut dans `.env`), pas une constante.
5. **Le back de développement doit tourner** pour développer un écran branché : sinon `make start` le dit en une ligne claire (« le back ne répond pas sur BACK_URL ») au lieu d'afficher une page blanche. Les tests Vitest et le `e2e` de composants **n'ont pas besoin du back** : ils utilisent le contrat figé et des doubles (ADR 0007).
6. **Playwright** : image ou étape de build avec les navigateurs (Chromium, WebKit) **dans Docker** ; les captures et rapports sont écrits dans un dossier ignoré par git. Les tests de bout en bout ne touchent **jamais** un serveur réel.
7. **Aucun secret dans l'image ni dans le dépôt** ; `.env` ne contient que des valeurs de développement sans secret ; `.env.local` est ignoré.
8. **Premier démarrage vérifié sur un clone neuf** : `make install && make start && make check` passe quand les ports habituels sont occupés (JF-001).

## Conséquences

- Positives : pas de réglage manuel, développement à une seule origine comme en production, versions identiques partout.
- Négatives : Docker Desktop doit tourner ; sous WSL, garder le dépôt dans le système de fichiers Linux (pas `/mnt/c`) ; deux dépôts à lancer (back puis front).
- Garde-fou : job CI « image Docker (build et fumée) » (ADR 0006), `make check` dans l'image, test de démarrage à froid dans JF-001.

## Alternatives écartées

- **CORS avec le back sur une autre origine en développement** : l'en-tête `Authorization` déclenche des requêtes de pré-vérification et le `localStorage` change d'origine, et on teste alors autre chose que ce qui sera livré.
- **Node sur l'hôte** : versions qui divergent de la CI.

## Mise en œuvre (JF-001, 2026-12-20)

- Node **26.15.1** (la LTS du jour, vérifiée sur l'image officielle), `node:26.15.1-bookworm-slim` (Debian : les navigateurs de Playwright n'existent pas pour Alpine). `.nvmrc`, `Dockerfile` et CI sont alignés.
- Ports : **front `18173`** (`FRONT_PORT` dans `.env`), e2e `18174` (interne au conteneur). Le back occupe `18080` (API), `18082` (faux serveur) et `15432` (base) : pas de collision.
- `compose.yaml` : service `front` (développement) et service `e2e` (profil `outils`, navigateurs dans l'image) ; `node_modules` dans le volume nommé `jeux-front_node_modules` ; `UID`/`GID` de la machine passés en argument de build ; `extra_hosts: host.docker.internal:host-gateway`.
- Sondage du disque par Vite activé par défaut (`VITE_POLLING=1`) : sous WSL, les changements ne sont pas toujours vus sinon.
- Images : `dev` (outils et serveur Vite), `e2e` (+ Chromium et WebKit), `construction` (`npm ci` + `vite build`), `statique` (Caddy minimal, sans domaine ni secret ; la CSP est posée par la bordure, JF-010).
