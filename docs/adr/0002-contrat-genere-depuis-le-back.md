# 0002 — Types générés depuis le contrat du back, copie figée

- **Statut** : Proposed
- **Date** : 2026-12-19
- **Liens** : `../jeux-back/docs/adr/0005-protocole-temps-reel-et-contrat.md`, `../jeux-back/docs/adr/0006-api-rest-v1.md`

## Contexte

Le back possède le contrat : `docs/api/openapi.json` (REST) et `docs/realtime/` (protocole WebSocket : texte, JSON Schema, exemples). Le front est un autre dépôt : sans copie figée et vérifiée, les deux dérivent en silence.

## Décision

1. **Copie figée à un commit précis du back** : `api/contract.json` (REST) et `api/realtime/` (schémas et exemples du protocole), avec `api/SOURCE.md` qui note le commit du back et la date.
2. **Types générés** : `src/api/schema.d.ts` par `openapi-typescript` (commité, jamais formaté ni édité à la main) ; types des messages WebSocket **générés depuis les JSON Schema** (outil à choisir et à vérifier à la date de JF-003, par exemple `json-schema-to-typescript`) dans `src/realtime/protocol.generated.ts`.
3. **Mise à jour** : `make api-update ref=<sha>` (copie le contrat du back à ce commit, régénère, **le diff est relu**). Un champ ajouté est compatible ; un champ retiré ou un sens changé est une rupture : le back prévient et l'ordre de livraison est back d'abord.
4. **Vérification en CI** : `make api-verify` échoue si les fichiers générés ne correspondent pas à la copie figée.
5. **Concordance par les exemples** : les exemples de messages du back (`api/realtime/examples/`) sont rejoués par un test du front : chaque exemple valide est accepté par le décodeur, chaque exemple invalide est refusé.
6. Appels REST par `unwrap(api.GET('/api/v1/…'))` avec le client de la session (l'uuid du joueur y est ajouté par un middleware, ADR 0003) ; une erreur du back est un **code** en majuscules **et en français** (`SALLE_PLEINE`, depuis le 2026-12-19) que l'écran distingue (table `errors` de `fr.ts`, typée sur le schéma nommé `CodeErreur` du contrat : un code ajouté par le back fait échouer la compilation tant qu'il n'a pas son texte), jamais un texte du back.
7. **Les noms qui viennent du contrat restent tels quels, en français** (schémas `Salle`, `JoueurDansSalle`, champs `salleCourante`, `estHote`, codes d'erreur, chemins `/api/v1/salles`). Les noms propres au front (composants, stores, fonctions, clés de texte) sont **en français sans accent**, sauf termes techniques (`View`, `Store`, `router`, `props`, `composable`…), comme le back (décision du propriétaire pour tout le projet, appliquée le 2026-12-20).

## Conséquences

- Positives : un changement de contrat casse la compilation ou la CI ; le front ne devine rien.
- Négatives : une étape manuelle (`api-update`) à chaque changement de contrat.
- Garde-fou : `make api-verify` (CI), test des exemples.

## Alternatives écartées

- Lire le contrat du back en direct à la compilation → deux dépôts couplés à l'exécution de la CI.
- Sous-module git ou paquet partagé → complexité de publication pour deux petits fichiers.

## Mise en œuvre (JF-002, 2026-12-20)

- **Outil REST** : `openapi-typescript` 7.13 (types) + `openapi-fetch` 0.17 (client), vérifiés à la date. `openapi-typescript` déclare `typescript ^5` en dépendance de pair alors que le projet est en TypeScript 6 : un `overrides` de `package.json` le fait utiliser le TypeScript du projet ; la génération et le typage sont vérifiés (`Salle | null`, enum `CodeErreur`, réponses `default` typées comme erreurs).
- **Copie figée** : `api/contract.json` est lue **à un commit** du back (`git show <sha>:docs/api/openapi.json`, jamais l'arbre de travail) ; `api/SOURCE.md` note le commit, sa date et l'empreinte `sha256`. Première copie : commit `d9d47f6` du back (contrat accepté par les deux agents) ; copie du 2026-12-20 : commit `f992064` (contrat complet des 7 routes, `PseudoFacultatifCorps.pseudo` nullable).
- **`make api-verify`** (aussi dans `make check` et la CI) échoue si la copie ne correspond plus à `SOURCE.md` ou si `src/api/schema.d.ts` n'est pas celui que la copie produit.
- **`baseUrl`** du client : `location.origin` (même origine, pas de CORS) et non une chaîne vide, car une URL relative ne se construit pas hors du navigateur (tests).
- **Types du protocole WebSocket** : pas encore générés ; le protocole du back n'est encore qu'un brouillon (`docs/realtime/protocole.md`, pas de schéma JSON). Reporté à JF-007, quand les schémas et exemples existent.
