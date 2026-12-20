# Contrat REST du back, copie figée

Fichier généré par `make api-update ref=<sha>` : ne pas modifier à la main. Le contrat est la propriété du dépôt back ; `api/contract.json` en est une copie à un commit précis, dont `src/api/schema.d.ts` est tiré (ADR 0002).

- Dépôt : `jeux-back`, fichier `docs/api/openapi.json`
- Commit : `d9d47f61fd32908b39c5cd29e43fc19838fa67c8`
- Date du commit : 2026-12-19T21:05:58+01:00
- Sujet : docs: contrat OpenAPI de l'identité et des salles, tickets JB-005 et JB-006
- sha256 : `754f568a0226cbc32fdb9c18e0d2a09eb3c992ee59846470c0d4aaada6a5d8b1`

`make api-verify` échoue si `api/contract.json` ne correspond plus à cette empreinte, ou si `src/api/schema.d.ts` n'est pas celui que ce contrat produit.
