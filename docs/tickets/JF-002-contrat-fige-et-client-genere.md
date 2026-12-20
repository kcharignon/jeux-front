# JF-002 — Contrat figé, client REST et types du protocole générés

**Type** : outillage. **Attend** : le back a fusionné un squelette qui publie `docs/api/openapi.json` (JB-003, JB-004) et le brouillon de protocole `docs/realtime/`. **Effort conseillé** : élevé.

## Contexte

ADR 0002. Le back possède le contrat ; le front en garde une copie figée et en génère ses types.

## À faire

1. `make api-update ref=<sha>` : copie `docs/api/openapi.json` du dépôt back à ce commit dans `api/contract.json`, copie `docs/realtime/` (schémas, exemples) dans `api/realtime/`, écrit `api/SOURCE.md` (commit et date), régénère `src/api/schema.d.ts` et les types du protocole.
2. Choisir et **vérifier à la date du jour** l'outil de génération des types depuis JSON Schema ; le justifier dans l'ADR 0002.
3. Client REST (`openapi-fetch`, même origine, `baseUrl` vide) avec un point d'accroche pour l'uuid du joueur (le middleware `Authorization` est écrit par JF-004), fonction `unwrap` qui transforme une erreur du back en erreur typée portant le **code** en majuscules et en français, typé sur le schéma nommé `CodeErreur` du contrat (les réponses `default` / `ErreurInattendue` doivent aussi sortir typées comme erreurs). Vérifier à ce moment-là la génération de `nullable` + `allOf` (`salleCourante`), des `enum` et de `format: uuid` / `date-time` (chaînes).
4. `make api-verify` (CI) : échoue si les fichiers générés ne correspondent pas à la copie figée.
5. Test de concordance : chaque exemple valide du back est accepté par le décodeur des messages, chaque exemple invalide est refusé.

## Critères d'acceptation

- Un champ retiré dans le contrat fait **échouer la compilation** du front.
- `make api-verify` passe en CI.
- Le diff de `api/contract.json` est lisible (formaté de façon stable).
