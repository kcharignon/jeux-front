# CLAUDE.md

Guide pour travailler sur `jeux-front`, le front Vue 3 de **Soirée jeux** : des jeux de société en ligne, en temps réel, entre proches, servis sur `https://soiree-jeux.kantin.eu`. Le back (API JSON et serveur WebSocket, PHP) est dans le dépôt frère `jeux-back` (`../jeux-back` sur la machine du propriétaire).

**État (2026-12-19) : le terrain est préparé, aucun code n'existe.** Ce dépôt contient les décisions proposées (ADR), la feuille de route, les principes produit, les skills et ce guide. Le premier agent commence par le skill `/jeux-demarrage`.

## Le projet en bref

- **Produit** : plusieurs joueurs se retrouvent dans une salle, choisissent un jeu et jouent ensemble en direct, depuis un **téléphone** (cible principale) ou un ordinateur. Les joueurs sont des proches du propriétaire, **pas des techniciens** : le produit se juge au premier essai d'un proche, seul, sans explication (skill `/jeux-po`, `docs/principes-produit.md`).
- **Deux dépôts distincts**, chacun autonome. **Le contrat vient du back** : OpenAPI (REST) et JSON Schema (WebSocket) ; ce dépôt en fige une copie à un commit précis du back et en génère ses types. Un changement de contrat sort d'abord côté back, compatible avec l'ancien front.
- **Hébergement** : même hébergeur et même domaine (`kantin.eu`) qu'un autre projet du propriétaire, sans rapport avec celui-ci. Aucun nouveau nom de domaine. **Tu ne connais pas cet autre projet et tu n'y touches pas.** Le front, l'API (`/api`) et le WebSocket (`/ws`) sont servis sous le même hôte : pas de CORS.
- **Langue** : le produit est **en français, au tutoiement**. **Le code est en français sans accent** (fichiers, composants, fonctions, variables, clés de texte, commentaires, tests), **sauf les termes techniques** (`View`, `Store`, `Pinia`, `Vue`, `router`, `props`, `composable`, `query`, `mutation`, `loader`, `handler`, `middleware`, noms de bibliothèques et de l'API du navigateur) : décision du propriétaire pour tout le projet, appliquée au front le 2026-12-20 (elle remplace la convention « identifiants en anglais » des premières versions de ce dépôt). Les noms qui viennent du contrat du back (types générés `Salle`, champs `salleCourante`, `estHote`, codes d'erreur `SALLE_PLEINE`, chemins `/api/v1/salles`) restent tels quels. Les ADR, la documentation, les commits et les PR sont en français (avec accents).

## Source de vérité

- **Décisions d'architecture** : `docs/adr/README.md`. À lire avant de développer ; l'ADR gagne sur ce fichier. Les ADR `Proposed` sont des propositions de la préparation du terrain : le premier agent les fait valider par le propriétaire (avec le ticket de cadrage du back, JB-001) avant de s'appuyer dessus. L'ADR 0003 (session par uuid) est `Accepted` : le propriétaire l'a tranché le 2026-12-19.
- **Feuille de route et tickets** : `docs/roadmap.md`, `docs/tickets/JF-xxx-*.md`. Le back a la sienne (`../jeux-back/docs/roadmap.md`, tickets `JB-xxx`).
- **Principes produit** : `docs/principes-produit.md` (parcours, voix, glossaire, erreurs).
- **Contrat du back** : `../jeux-back/docs/api/openapi.json`, `../jeux-back/docs/realtime/` (protocole, schémas, exemples). **En lecture seule** : tu ne modifies pas le dépôt back depuis ici ; dis dans ta PR ce qu'il faut y changer.
- **Skills** (`.claude/skills/`) : `/jeux-demarrage` (première session), `/jeux-front-dev` (écrans, requêtes, tests, qualité), `/jeux-front-temps-reel` (client WebSocket, reprise, plateaux), `/jeux-po` (simplicité, textes, glossaire).
- Changer une convention = mettre à jour l'ADR, ce fichier, le skill concerné et la feuille de route dans le même commit.

## Stack (ADR 0001, proposée)

Vue 3 (`<script setup>`, Composition API) + TypeScript **strict** + Vite ; Vue Router ; Pinia pour le peu d'état global ; **TanStack Query** pour les données serveur (REST) ; client OpenAPI **généré** (`openapi-typescript` + `openapi-fetch`) ; Tailwind + composants accessibles sans style imposé (Reka UI) ; Vitest + Vue Test Utils ; Playwright ; oxlint + ESLint (`eslint-plugin-vue`) + Prettier ; `vue-tsc`. Dernière LTS de Node à la date d'initialisation (`.nvmrc`), `npm`. **Tout tourne dans Docker** (pas de Node sur l'hôte) : passer par `make`.

## Environnement de développement (ADR 0008, proposée)

- **Tout passe par `make` et Docker** ; le Node de l'hôte n'est jamais utilisé (même version que la CI et l'image). `node_modules` dans un volume nommé.
- **Port de développement haut propre au projet**, jamais 5173, 80, 443, 8080, 8443 (déjà pris sur la machine) ; ne jamais arrêter un conteneur qui n'est pas de ce projet.
- **Une seule origine en développement** : le serveur Vite relaie `/api` vers le back de développement (`BACK_URL`) et `/ws` vers son serveur temps réel (`REALTIME_URL`, port 18081), par `host.docker.internal`. Jamais d'adresse de back en dur, jamais de contournement par CORS.
- Dépannage (Docker arrêté, page blanche, fichiers `root`, rechargement sous WSL, Playwright) : `.claude/skills/jeux-front-dev/references/environnement-dev.md`.

## Règles d'architecture du front

- **Aucune logique de règle de jeu dans un composant.** Le serveur fait autorité : le front **affiche**, **saisit**, **envoie des intentions**, **relit**. Il peut griser un bouton pour l'ergonomie (« ce n'est pas ton tour »), jamais décider d'un résultat, d'un ordre ou d'un tirage.
- **Types de l'API générés, jamais écrits à la main** (`src/api/schema.d.ts` pour le REST, types du protocole générés depuis les JSON Schema) : un changement de contrat doit casser la compilation.
- **Données serveur par TanStack Query** (clés exportées par fonctionnalité (`src/fonctionnalites/`)) ; **état du temps réel dans un store dédié** (machine d'états de connexion, dernier `seq`, vue courante de la salle et de la partie), jamais dispersé dans les composants. Un seul module parle au WebSocket (`src/fonctionnalites/temps-reel/`) ; aucun composant n'ouvre une connexion.
- **Session** (ADR 0003, décision du propriétaire du 2026-12-19) : pas de JWT, pas de cookie. Le **seul justificatif est l'uuid v7** du joueur, rendu **une seule fois, par `POST /api/v1/joueurs`** (aucune autre réponse ne le contient), gardé dans `localStorage` (`sj.joueur`, toujours dans un `try/catch`, lu à chaque requête, écrit « si absent ») et envoyé **uniquement** en `Authorization: Bearer` vers `/api`. **C'est un secret** : jamais affiché, ni dans une adresse, un journal, le DOM, le cache de requêtes ou un message WebSocket. Un `401 NON_AUTHENTIFIE` est la seule fin de session (on oublie l'uuid, on redemande un pseudo, on garde la destination) ; un `429`, un `5xx` ou une coupure réseau ne l'effacent jamais. Le pseudo du joueur ne change pas ; un pseudo déjà pris dans une salle se corrige en rappelant `rejoindre` avec `{pseudo}` (même uuid, jamais un nouveau joueur). Le ticket WebSocket n'est jamais dans une adresse.
- **Textes** : jamais de chaîne en dur dans un composant, tout dans `src/i18n/fr.ts` ; tutoiement ; une clé manquante fait un `console.warn`, donc **échoue le test**. Le texte d'une erreur du serveur vient d'un **code en français** (`SALLE_PLEINE`, enum du contrat) traduit côté front ; la table `errors` est typée sur cet enum.
- **Rien d'une donnée de joueur n'est du HTML** : un pseudo, un nom de salle s'affichent en texte (jamais `v-html`, `innerHTML`, `eval`).
- **Couleurs par jetons** (`theme.css`, clair et sombre) ; jamais d'hexadécimal dans un composant. **Jamais la couleur seule** pour porter une information de jeu (équipes, tour, cartes).
- **Mobile d'abord** : 360 px de large, cibles tactiles ≥ 44 px, un bouton principal visible sans défiler, aucune interaction qui exige un survol ou un glisser-déposer sans alternative au toucher, `prefers-reduced-motion` respecté, zones de sécurité (encoche) respectées, champs de saisie à 16 px au moins (iOS zoome sinon).
- **CSP de production** : `default-src 'self'` ; `script-src 'self'` ; `connect-src 'self' wss://soiree-jeux.kantin.eu` (écrire le `wss://` explicitement, tester sur Safari) ; `frame-ancestors 'none'` ; aucune image externe ; pas de script en ligne. Ne rien relâcher sans ADR.
- **Service worker (si installable)** : ne met **aucune réponse de `/api`** en cache et ne touche jamais `/ws` ; il ne sert que les fichiers statiques de l'application. Une mise à jour ne recharge pas la page pendant une partie.

## Tests (ADR 0007, pyramide)

- **Composant** (Vitest + Vue Test Utils, `stubApi`, faux serveur WebSocket, routeur et stores réels) : textes, états, refus du back, enchaînements. **Choix par défaut.** Un appel d'API non prévu fait échouer le test.
- **Unitaire pur** (`// @vitest-environment node` en tête, aucun `.vue` importé) : logique de reprise, machine d'états, mise en forme.
- **Bout en bout (Playwright)** seulement pour ce que jsdom ne voit pas : mise en page à 360 px, contraste (axe, les deux thèmes), clavier et focus réels, reconnexion après coupure réseau simulée, un parcours nominal à deux joueurs. Projets : téléphone (Pixel 7) par défaut, **WebKit (iPhone)** et bureau pour les tests qui le justifient. Jamais de `waitForTimeout`.
- Test visuel : **lire les captures** (mobile et bureau, clair et sombre) avant de conclure ; un écran visible non vu n'est pas fini.
- Seuil de couverture en **cliquet** (il ne baisse jamais). Aucun `console.warn` / `console.error` toléré pendant un test.

## Qualité et livraison

- `make check` (lint, format, vérification du contrat copié, types, tests) **avant chaque commit** ; `make quality` avant la PR ; `npm audit` en CI (les dépendances de production bloquent dès « high »). Dependabot hebdomadaire, majeures à la main.
- Une **release GitHub** (tag `vX.Y.Z` sur `main`) construit l'image statique, la publie sur GHCR et la déploie avec le `deploy.sh` du **back** (`deploy.sh front vX.Y.Z`) ; **l'approbation du déploiement est au propriétaire**. Aucun nom de domaine, secret ni identifiant dans l'image. ADR 0006.
- Un commit par unité logique, message court **en français** (`feat:`, `fix:`, `docs:`, `chore:`, `refacto:`), **sans `Co-Authored-By`**. Jamais de push sur `main`, de force-push, de `--no-verify`. Une branche par ticket, une PR par ticket, description du modèle (Quoi / Vérifié / À relire), sans pied d'attribution. **Tant que le propriétaire n'a pas dit « tu peux fusionner » pour ce dépôt, tu ouvres la PR et tu t'arrêtes ;** ensuite, seulement si **tous** les contrôles sont verts.
- Le propriétaire **n'est pas devops** : une seule étape par message, le but en une phrase, ce qu'il doit voir si ça marche, puis tu attends. Aucun secret dans le chat.
