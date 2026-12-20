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
