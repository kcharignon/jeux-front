# 0001 — Stack, outillage et qualité du front

- **Statut** : Proposed
- **Date** : 2026-12-19
- **Liens** : [0002](0002-contrat-genere-depuis-le-back.md), [0007](0007-pyramide-de-tests.md), `../jeux-back/docs/adr/0008-tests-et-garde-fous.md`

## Contexte

Le propriétaire veut un front Vue pour des jeux en temps réel utilisés surtout sur téléphone. Le back PHP a des garde-fous stricts (analyse statique, règles d'architecture, couverture en cliquet) ; le front doit avoir leurs équivalents.

## Décision

1. **Vue 3 + TypeScript strict + Vite**, Composition API et `<script setup>`, Vue Router, Pinia pour le peu d'état global.
2. **Données serveur (REST) : TanStack Query** (cache, invalidation après écriture, états de chargement et d'erreur uniformes). **État du temps réel : un store dédié** (ADR 0004), pas TanStack Query.
3. **Client API généré depuis le contrat** (ADR 0002) : aucun type d'API écrit à la main.
4. **Équivalents des garde-fous du back** :

   | Back (PHP) | Front |
   |---|---|
   | PHPStan | `vue-tsc` (TypeScript `strict` + `noUncheckedIndexedAccess`) |
   | Règles de style | oxlint + ESLint (`eslint-plugin-vue`, TypeScript), Prettier |
   | PHPUnit, couverture à seuil | Vitest + Vue Test Utils, seuil de couverture qui ne baisse jamais |
   | Tests de bout en bout | Playwright (téléphone, bureau, WebKit) |
   | `composer audit` | `npm audit --omit=dev --audit-level=high` en CI |
   | Dependabot | Dependabot hebdomadaire, mineures et correctifs groupés, majeures à la main |
   | `make quality` | `make check` puis `make quality` |

5. **Sortie de test sans bruit** : un `console.warn` ou `console.error` pendant un test le fait échouer.
6. **Node : dernière LTS à la date d'initialisation** (`.nvmrc`, CI, image Docker), `npm`. **Tout tourne dans Docker** (pas de Node sur l'hôte) : `make install`, `make start`, `make check`, `make quality`, `make e2e`.
7. Les avis de sécurité des outils de développement sont listés mais ne bloquent pas la CI (ils n'atteignent pas le bundle) ; ceux des dépendances de production bloquent dès « high ».
8. **Composants** : Tailwind pour la mise en forme, composants accessibles **sans style imposé** (Reka UI) pour les éléments à comportement complexe (boîtes de dialogue, menus), enveloppés dans des composants `Ui*` du projet ; catalogue visible sur une page `/design` publique.

## Conséquences

- Positives : même niveau d'exigence qu'au back ; un changement de contrat casse la compilation ; une pile éprouvée par ailleurs.
- Négatives : outillage à entretenir ; Docker obligatoire.
- Garde-fou : `make check` en CI ; seuil de couverture ; `npm audit`.

## Alternatives écartées

- Nuxt (rendu serveur) → inutile pour une SPA derrière une session, plus de surface.
- Un moteur de jeu 2D / 3D (Phaser, Pixi, three.js) comme base → trop lourd pour des jeux de société ; à reconsidérer **jeu par jeu** par un ADR si un plateau l'exige.
- Écrire les types d'API à la main → divergence silencieuse avec le back.
