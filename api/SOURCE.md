# Contrat du back (REST et temps réel), copie figée

Fichiers générés par `make api-update ref=<sha>` : ne pas modifier à la main. Le contrat est la propriété du dépôt back ; `api/contract.json` (REST) et `api/realtime/` (WebSocket) en sont des copies à un commit précis. `src/api/schema.d.ts` est tiré du contrat REST (ADR 0002) ; les tests rejouent les exemples de `api/realtime/examples/` contre les schémas de `api/realtime/schemas/`.

- Dépôt : `jeux-back`, fichiers `docs/api/openapi.json` et `docs/realtime/{protocole.md,schemas/,examples/}`
- Commit : `962a9a269434bccb1ee2f658e34a5e5e1c9fd221`
- Date du commit : 2026-12-20T20:05:44+01:00
- Sujet : feat: lancer une partie depuis la salle — POST /salles/{code}/parties, Salle.partie, partie.lancee (JB-008, étape 2) (#43)
- sha256 (contrat REST) : `ce023edd107f3862930bbe18e411d64c70c87f046f8c9d26c4284bdd797f1d81`
- sha256 (contrat temps réel, empreinte de la liste des fichiers) : `d7de24db0dfe961a968694fd23c02962de9f1e41922e9fc8801990985d2ab72d`

`make api-verify` échoue si `api/contract.json` ou `api/realtime/` ne correspondent plus à ces empreintes, ou si `src/api/schema.d.ts` n'est pas celui que le contrat REST produit.
