# Feuille de route de `jeux-front`

Suivi vivant. Cadrage du 2026-12-19. **À lire par tout agent qui reprend le projet**, dans cet ordre : `CLAUDE.md`, `docs/adr/README.md`, ce fichier, `docs/principes-produit.md`, puis le ticket en cours dans `docs/tickets/`.

Règles : un ticket = une branche = une PR ; on coche ici dans la même PR ; un bug vu en passant est noté sous « Hors périmètre » ; **le front suit le back par le contrat** : un ticket `JF` qui a besoin d'un message ou d'une route attend que le ticket `JB` correspondant soit **fusionné**, puis fige le contrat (`make api-update ref=<sha>`). Le back a sa feuille de route (`../jeux-back/docs/roadmap.md`).

## Ordre d'exécution

| Ticket | Titre | Attend (back) | État |
|---|---|---|---|
| JF-000 | Cadrage : valider les ADR du front avec le propriétaire (en même temps que JB-001 du back) | JB-001 | à faire |
| [JF-001](tickets/JF-001-squelette-docker-qualite-ci.md) | Squelette : Vue, Vite, TypeScript strict, Docker, `make`, qualité, CI | — | à faire |
| [JF-002](tickets/JF-002-contrat-fige-et-client-genere.md) | Contrat figé, client REST et types du protocole générés, `api-verify` en CI | JB-003, JB-004 | à faire |
| JF-003 | Design : jetons clair et sombre, composants `Ui*`, page `/design`, test de voix, textes `fr.ts` | JF-001 | à faire |
| JF-004 | Session invité : pseudo, rafraîchissement unique, garde de routes, stockage vérifié | JB-005 | à faire |
| JF-005 | Salle : créer, rejoindre par code ou lien, quitter, liste des joueurs (REST) | JB-006 | à faire |
| JF-006 | Client temps réel : machine d'états, ticket, `hello`, reprise, faux serveur de test | JB-007 | à faire |
| JF-007 | Premier plateau (jeu traceur) : vue, intentions, aide « Comment on joue ? », annonces `aria-live` | JB-008 | à faire |
| JF-008 | Reprise visible : bandeau « On te reconnecte… », coupure réseau en bout en bout, WebKit | JB-009 | à faire |
| JF-009 | Installable (manifeste, icônes, service worker statique seulement), mise à jour sans recharger une partie | JF-001 | à faire |
| JF-010 | Livraison : image statique, release, déploiement par le back, CSP et en-têtes vérifiés | JB-010 | à faire |
| JF-011 | Deuxième plateau à information cachée (main privée) | JB-011 | à faire |

## Hors périmètre (noté, non traité)

Comptes avec e-mail, historique et classements, chat, notifications push, application native.

## Définition de « terminé » d'un ticket

Voir le skill `/jeux-front-dev` (Definition of Done) : `make check` et `make quality` verts, test composant + (si nécessaire) bout en bout, **captures lues** (mobile et bureau, clair et sombre), textes dans `fr.ts` conformes à `docs/principes-produit.md`, PR décrite.
