# Contrat du back (REST et temps réel), copie figée

Fichiers générés par `make api-update ref=<sha>` : ne pas modifier à la main. Le contrat est la propriété du dépôt back ; `api/contract.json` (REST) et `api/realtime/` (WebSocket) en sont des copies à un commit précis. `src/api/schema.d.ts` est tiré du contrat REST (ADR 0002) ; les tests rejouent les exemples de `api/realtime/examples/` contre les schémas de `api/realtime/schemas/`.

- Dépôt : `jeux-back`, fichiers `docs/api/openapi.json` et `docs/realtime/{protocole.md,schemas/,examples/}`
- Commit : `5f4be48f826184443a596133c422370448448831`
- Date du commit : 2026-12-21T00:41:54+01:00
- Sujet : feat: « Dessine des mots » en direct — messages game.*, échéances sondées par le serveur, relais du dessin, reprise par game.join (JB-017.2) (#47)
- sha256 (contrat REST) : `486dc27afa67473b516ed5cc24b85dd00c58dae8838cf9169702b141fabf0c73`
- sha256 (contrat temps réel, empreinte de la liste des fichiers) : `826da71f54307ecd762a0c669af8a76fa17a04c8dce656dbcdfdd13122677e95`

`make api-verify` échoue si `api/contract.json` ou `api/realtime/` ne correspondent plus à ces empreintes, ou si `src/api/schema.d.ts` n'est pas celui que le contrat REST produit.
