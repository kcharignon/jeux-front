# 0007 — Pyramide de tests : composant d'abord, peu de bout en bout

- **Statut** : Proposed
- **Date** : 2026-12-19
- **Liens** : [0001](0001-stack-du-front.md), [0004](0004-client-temps-reel.md)

## Contexte

Les tests de bout en bout dans un navigateur sont lents et instables. Un jeu en temps réel tente de multiplier les scénarios (deux joueurs, reconnexion, tours) : sans règle, la CI devient lente et peu fiable.

## Décision

1. **Composant par défaut** : Vitest + Vue Test Utils + jsdom, routeur et stores réels, API simulée (`stubApi`), faux serveur WebSocket. Textes, états, refus du back, enchaînements.
2. **Unitaire pur** : `// @vitest-environment node` en première ligne, aucun `.vue` importé (même par le routeur). Machine d'états de connexion, reprise, mise en forme, avec **minuteries simulées**.
3. **Bout en bout (Playwright)** seulement pour ce que jsdom ne voit pas : mise en page à 360 px, contraste (axe, deux thèmes dans la même visite), clavier et focus réels, coupure réseau simulée puis reprise, un parcours nominal à **deux joueurs** (deux contextes de navigateur). Projets : téléphone (Pixel 7) par défaut ; **WebKit (iPhone)** et bureau étiquetés pour ce qui l'exige. Un test n'est joué qu'une fois (sur le téléphone) sauf étiquette.
4. **Isolation** : les tests s'exécutent en parallèle, sans état partagé ; jamais de variable de module modifiée par un test ; jamais de `waitForTimeout`.
5. **Concordance du contrat** : les exemples de messages du back sont rejoués (ADR 0002).
6. **Sortie propre** : aucun `console.warn` / `console.error` toléré ; une clé de texte manquante échoue le test.
7. **Couverture en cliquet** : seuil dans `vitest.config.ts`, il ne baisse jamais, on le remonte quand la mesure le permet. Retirer ou descendre un test : lire les deux, contrôle par mutation, tableau de remplacement dans la PR.
8. **Budget** : la suite de bout en bout reste courte (quelques minutes) ; si elle dépasse, chercher ce qui peut descendre dans la pyramide avant de la découper.

## Conséquences

- Positives : CI rapide, échecs localisables.
- Négatives : un faux serveur WebSocket à maintenir ; peu de scénarios « vrais » à deux navigateurs.
- Garde-fou : seuil de couverture, `make check`, revue de la pyramide à chaque PR de tests.

## Alternatives écartées

- Tout en Playwright → lent, instable.
- Tester le temps réel seulement en intégration contre le vrai back → couplage des CI, résultats non reproductibles.
