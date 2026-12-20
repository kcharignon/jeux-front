---
name: jeux-front-dev
description: Développer le front web de Soirée jeux (Vue 3 + TypeScript, dépôt `jeux-front`) : un écran, un composant, une requête d'API, un texte, un test Vitest ou Playwright, une mise à jour du contrat du back, un plateau de jeu, le design et l'accessibilité, la livraison. À utiliser pour tout ticket JF-xxx ; à lire avec `jeux-front-temps-reel` pour tout ce qui touche au WebSocket et `jeux-po` pour les textes et parcours.
---

# jeux-front-dev — développer le front de Soirée jeux

Vue 3 (`<script setup>`), TypeScript strict, Vite, Pinia, TanStack Query, client OpenAPI généré, Tailwind + composants accessibles (Reka UI), Vitest, Playwright. **Tout tourne dans Docker** (pas de Node sur l'hôte) : passer par `make`.

## 0. Avant toute chose

1. Lire `CLAUDE.md`, `docs/adr/README.md` (stack 0001, contrat 0002, session 0003, temps réel 0004, design 0005, livraison 0006, tests 0007, environnement Docker 0008), `docs/principes-produit.md` et le ticket `docs/tickets/JF-xxx-*.md`. En cas de désaccord entre `CLAUDE.md` et un ADR, **l'ADR gagne**.
2. Vérifier que le **ticket du back** dont dépend le tien est fusionné et que le contrat est figé à ce commit (`api/SOURCE.md`). Sinon, attends ou dis-le : n'invente pas un champ.
3. Un module décrit par un ticket n'existe peut-être pas encore : vérifier dans `src/` (`git log`, l'arborescence) avant de l'utiliser.
4. Règles transverses : aucune donnée réelle de joueur dans le code, un test, une capture ou une PR (valeurs factices) ; jamais de déploiement, de release ni de secret sans le propriétaire ; commits courts en français **sans `Co-Authored-By`** ; travailler dans un worktree dédié quand d'autres agents travaillent, jamais dans le dossier d'un autre agent (et pour Docker, un nom de projet et un port propres dans **la même commande**) ; ne pas modifier le dépôt back : dire dans la PR ce qu'il faut y changer.
5. Le front ou `make start` ne démarre pas (Docker arrêté, port pris, page blanche, fichiers `root`, back non lancé) : `references/environnement-dev.md`.

## 1. Commandes (Makefile, `make help` les liste ; à créer par JF-001)

| Commande | Rôle |
|---|---|
| `make check` | lint (oxlint + ESLint), Prettier, `api-verify`, `vue-tsc`, Vitest : **avant chaque commit** |
| `make quality` | `check` + audit + ce que rejoue la CI hors navigateurs |
| `make test-coverage` | seuil en cliquet dans `vitest.config.ts` : il ne baisse **jamais** |
| `make api-update ref=<sha>` | fige le contrat du back à ce commit, régénère les types, **relire le diff** |
| `make api-verify` | échoue si les fichiers générés ne correspondent pas à la copie figée |
| `make e2e` / `make e2e-visual` | Playwright (téléphone, bureau, WebKit) ; captures et rapport |
| `make start` / `make stop` | le front sur un port de développement, branché sur le back de développement |

Les sorties de `make check` se lisent **en entier** : un échec Prettier, de type ou de couverture bloque la CI. `src/api/schema.d.ts` et les types générés du protocole ne se formatent ni ne s'éditent jamais à la main.

## 2. Conventions

- **Types de l'API générés, jamais écrits à la main.** Appels REST par `unwrap(api.GET('/api/v1/…'))` avec le client de la session ; données serveur par TanStack Query (`queries.ts` par feature, clés exportées).
- **Aucune règle de jeu dans un composant.** Le front affiche, saisit, envoie des intentions, relit. Désactiver un bouton d'après la vue reçue est permis ; décider d'un résultat ne l'est pas.
- **Erreurs du back** : le message est un **code** en majuscules **et en français** (`SALLE_PLEINE`, `PSEUDO_DEJA_PRIS`, schéma `CodeErreur` du contrat ; le protocole WebSocket suit la même règle : `PAS_TON_TOUR`, `ACTION_ILLEGALE`…). Un code que l'écran doit distinguer reçoit son texte dans `errors` de `fr.ts` (table typée sur l'enum : un code ajouté sans texte casse la compilation) ; un code inconnu ou une réponse sans code retombe sur le texte du statut HTTP, une coupure réseau sur `RESEAU`. On reformule le texte, **jamais** le code.
- **Textes** : jamais de chaîne en dur ; tout dans `src/i18n/fr.ts` ; tutoiement ; une clé manquante fait un `console.warn` donc **échoue le test** ; le test de voix échoue sur un « vous », un impératif en « -ez », un point d'exclamation ou une phrase trop longue.
- **Couleurs par jetons** (`src/design/theme.css`, clair et sombre, classes Tailwind de jeton) ; jamais d'hexadécimal dans un composant. Composants `Ui*` ; catalogue sur `/design`.
- **Données de joueur = texte** : pseudo et nom de salle ne passent jamais par `v-html`, `innerHTML` ni `eval`.
- **Session** (ADR 0003) : l'**uuid v7 du joueur** est le seul justificatif, en `localStorage` (`sj.joueur`) et en `Authorization: Bearer` vers `/api` seulement ; `sj.pseudo` pré-remplit le champ. **Toujours dans un `try/catch`** (le navigateur peut refuser), lu à chaque requête (un autre onglet peut l'avoir changé). **L'uuid est un secret** : jamais affiché, ni dans une adresse, un journal, le DOM ou le cache de requêtes. Seul `401 NON_AUTHENTIFIE` le fait oublier. Un pseudo pris se corrige par `rejoindre {pseudo}` (même uuid).
- **CSP de production** : `default-src 'self'` ; `script-src 'self'` ; `connect-src 'self' wss://soiree-jeux.kantin.eu` ; `frame-ancestors 'none'` ; aucune image externe, aucun script en ligne. Ne rien relâcher sans ADR.
- **Accessibilité et mobile** : WCAG AA, cibles ≥ 44 px, clavier, focus visible, deux thèmes, `prefers-reduced-motion`, jamais la couleur seule, 360 px de large, champs à 16 px au moins, zones de sécurité (encoche).
- **Hors ligne** : le service worker (s'il existe) ne met aucune réponse de `/api` en cache et ne touche jamais `/ws`. Une action de jeu est désactivée quand la connexion est perdue, avec une explication courte.

## 3. Recettes

### 3.1 Nouvel écran ou nouvelle fonctionnalité
1. Contrat à jour : `make api-update ref=<sha du back fusionné>` ; un champ ajouté est compatible, un champ retiré est une rupture.
2. `src/features/<feature>/queries.ts` (clés, `useQuery` / `useMutation`, invalidations), vue + composants, route (protégée par défaut ; `meta.public` seulement pour une page publique), textes dans `fr.ts`, composants `Ui*`.
3. Tests Vitest à côté (`__tests__/`) avec `stubApi` et le contexte d'application des aides : un appel d'API non prévu fait échouer le test. Cas : chargement, vide, succès, **chaque code d'erreur du back**, connexion perdue.
   Un test sans DOM ni `.vue` porte `// @vitest-environment node` en première ligne (jsdom coûte du temps) et n'importe aucun `.vue`, même par le routeur.
4. Bout en bout (ADR 0007) : API simulée par `page.route`, axe (`@axe-core/playwright`) sans violation A/AA dans **les deux thèmes**, mesures à 360 px. Un test n'est joué qu'une fois, sur le téléphone ; étiquette pour le bureau ou WebKit seulement si ce qu'il vérifie en dépend. Tests isolés, parallèles, jamais de `waitForTimeout`.
5. **Test visuel** : `make e2e-visual`, **lire les captures** (mobile et bureau, clair et sombre) avant de conclure. Un écran visible non vu n'est pas fini.
6. Compter les touches du parcours avant / après (`jeux-po`).

### 3.2 Nouveau texte ou nouveau code d'erreur
Ajouter la clé dans `fr.ts`, brancher le code dans la table `errors`, tester la fonction qui traduit une erreur. Trois phrases : ce qui s'est passé, ce qui est sauf, une action.

### 3.3 Nouveau jeu (plateau)
1. Le back a fusionné le jeu et son schéma d'action ; contrat figé.
2. `src/features/games/{nom}/` : un composant plateau qui reçoit **la vue du joueur** et émet des **intentions** (jamais d'état complet, jamais de règle) ; en SVG ou HTML/CSS ; dimensionné par son conteneur ; images locales.
3. Interactions **au toucher simple** (choisir puis toucher la destination ; le glisser-déposer est un bonus jamais requis), annonces `aria-live` poli des changements de tour et de fin de partie, **jamais la couleur seule**.
4. Aide « Comment on joue ? » en cinq lignes, textes dans `fr.ts`, nom du jeu dans le catalogue venu du back.
5. Tests : composant (vue → rendu, clic → intention, vue privée jamais exposée aux autres), un parcours de bout en bout à deux contextes de navigateur pour le jeu traceur seulement, captures lues.

### 3.4 Nom de joueur ou de salle
Champ à 2–20 caractères, espaces normalisés côté serveur ; le front affiche toujours en texte (`{{ }}`, jamais `v-html`) dans un `<bdi>` (un pseudo ne doit pas pouvoir inverser l'affichage de son voisin), tronque avec une ellipse sans casser la mise en page, gère les caractères longs ou sans espace, et compte les caractères comme le back (points de code : `[...pseudo].length`, pas `.length`). Le pseudo qui fait foi est celui que le back rend, pas celui qui a été tapé.

## 4. Definition of Done

- [ ] `make check` vert ; `make quality` avant la PR ; seuil de couverture non abaissé
- [ ] Textes dans `fr.ts` conformes à `docs/principes-produit.md`, couleurs par jetons, aucune image externe, aucun `v-html`, aucune règle de jeu dans un composant
- [ ] Test composant + (si utile) bout en bout + axe dans les deux thèmes ; **captures lues** (mobile et bureau)
- [ ] Contrat figé à jour (`api/SOURCE.md`), diff relu
- [ ] PR au modèle du dépôt (Quoi / Vérifié / À relire : touches avant / après et décisions), sans pied d'attribution
- [ ] Tous les contrôles de la CI verts ; fusion seulement si le propriétaire l'a autorisée pour ce dépôt

## 5. Livraison

- Une branche depuis `main` à jour par ticket (`feat/jf-0xx-…`), un ticket = une PR = une fusion avant le suivant.
- Un changement d'API cassant sort d'abord côté back, compatible avec l'ancien front ; le front fige ensuite le contrat sur le commit fusionné du back.
- Release : tag `vX.Y.Z` sur `main`, image construite par la CI, mise en ligne par le `deploy.sh` du back ; **l'approbation du déploiement est au propriétaire**.
- Si un contrôle rouge n'a rien à voir avec ton changement et est connu comme instable : deux tentatives raisonnables de relance, sinon laisser la PR ouverte et le dire. Ne jamais masquer un test, une règle de lint ou la couverture.

## 6. Erreurs fréquentes

- Écrire un type d'API à la main, ou oublier `make api-update` après un changement du back.
- Une clé de texte absente, ou un `console.warn` laissé.
- `localStorage` sans `try/catch`, une autre clé que `sj.joueur` et `sj.pseudo`, ou l'uuid du joueur affiché, journalisé, mis dans une adresse ou gardé dans le cache de requêtes. Oublier l'uuid sur un `429`, un `5xx` ou une coupure réseau (seul `401 NON_AUTHENTIFIE` le fait).
- Ouvrir un WebSocket depuis un composant (un seul module le fait).
- Se fier à la couleur seule (équipes, tour) ; un glisser-déposer sans alternative au toucher.
- Un plateau qui ne tient pas à 360 px, ou un champ de saisie en dessous de 16 px (zoom iOS).
- Recharger la page pendant une partie à cause d'une mise à jour du service worker.

## 7. Interdits

Contacter un site ou une API tiers ; mettre une donnée réelle de joueur dans le code, un test, une capture ou une PR ; `eval` / `v-html` / `innerHTML` sur une donnée de joueur ou du back ; relâcher la CSP ; baisser le seuil de couverture ; `--no-verify`, force-push, push sur `main` ; fusionner une PR dont un contrôle n'est pas vert ; déployer, créer un tag ou une release sans le propriétaire.
