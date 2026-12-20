# Contrat REST du back, copie figée

Fichier généré par `make api-update ref=<sha>` : ne pas modifier à la main. Le contrat est la propriété du dépôt back ; `api/contract.json` en est une copie à un commit précis, dont `src/api/schema.d.ts` est tiré (ADR 0002).

- Dépôt : `jeux-back`, fichier `docs/api/openapi.json`
- Commit : `f992064095088a52aac1bb68e13924d5c55ac8d8`
- Date du commit : 2026-12-20T10:33:50+01:00
- Sujet : chore: make start met aussi la base à jour (migrations)
- sha256 : `11bc139c046278064044921df4c1e61472ec5eb3ecd0c8df3b8647078efa010e`

`make api-verify` échoue si `api/contract.json` ne correspond plus à cette empreinte, ou si `src/api/schema.d.ts` n'est pas celui que ce contrat produit.
