# JF-001 — Squelette : Vue, Vite, TypeScript strict, Docker, `make`, qualité, CI

**Type** : mise en place (le premier code du dépôt), **sans écran métier**. **Effort conseillé** : élevé (les garde-fous posés ici durent).

## Contexte

Rien n'existe. ADR 0001 et 0007. Tout tourne dans Docker : pas de Node sur l'hôte.

## À faire

1. Projet Vue 3 + TypeScript strict (`noUncheckedIndexedAccess`) + Vite, Vue Router, Pinia, TanStack Query. Dernière LTS de Node **vérifiée à la date du jour** (`.nvmrc`, Dockerfile, CI).
2. Docker de développement (**ADR 0008** : volume `node_modules`, UID de l'hôte, proxy Vite vers le back par `BACK_URL`) et `Makefile` : `make install`, `make start` (port de développement haut, jamais 5173, 80, 443, 8080, 8443 ; noté dans le `README`), `make stop`, `make check`, `make quality`, `make help`.
3. Outils : oxlint + ESLint (`eslint-plugin-vue`), Prettier, `vue-tsc`, Vitest (+ Vue Test Utils, jsdom), seuil de couverture en cliquet, **échec sur tout `console.warn` / `console.error`**, Playwright (projets téléphone, bureau, WebKit) avec un test de fumée.
4. CI GitHub Actions : qualité et tests, bout en bout, `npm audit` (production bloquante dès « high »), construction de l'image statique. Dependabot hebdomadaire. Modèle de PR.
5. Une page d'accueil vide, une route, un test composant et un test de bout en bout de fumée, pour prouver la chaîne.
6. `README.md` : démarrer en cinq commandes.

## Critères d'acceptation

- `make install && make check` passe sur une machine neuve et en CI.
- Un `console.warn` volontaire dans un test fait échouer la suite.
- Aucun nom de domaine ni secret dans l'image ni dans le dépôt.
