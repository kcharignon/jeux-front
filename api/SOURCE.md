# Contrat REST du back, copie figée

Fichier généré par `make api-update ref=<sha>` : ne pas modifier à la main. Le contrat est la propriété du dépôt back ; `api/contract.json` en est une copie à un commit précis, dont `src/api/schema.d.ts` est tiré (ADR 0002).

- Dépôt : `jeux-back`, fichier `docs/api/openapi.json`
- Commit : `d20195501dbb2d8cdcf8e271200e759d55fa9699`
- Date du commit : 2026-12-20T12:06:39+01:00
- Sujet : feat: changer de pseudo à tout moment, même en salle — PUT /api/v1/moi/pseudo, tout ou rien entre Identite et Salle (JB-013)
- sha256 : `9c9b5a379770fcd33600cae0c8b81e3211a6ac99a5b08a6582885f4af4cbc4b4`

`make api-verify` échoue si `api/contract.json` ne correspond plus à cette empreinte, ou si `src/api/schema.d.ts` n'est pas celui que ce contrat produit.
