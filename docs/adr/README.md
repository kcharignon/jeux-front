# Décisions d'architecture du front

Décisions de `jeux-front`. **À relire avant de développer.** Format : [0000-template.md](0000-template.md). Une décision remplacée n'est jamais supprimée : on passe son statut à `Superseded by …`.

Statuts au 2026-12-19 : ce sont des **propositions** écrites pendant la préparation du terrain, avant tout code ; le premier agent les fait valider (ou amender) par le propriétaire, puis les passe en `Accepted`. Les décisions communes aux deux dépôts (deux dépôts, sous-domaine, hébergeur) sont dans `../jeux-back/docs/adr/0001-deux-depots-un-sous-domaine.md` (acceptée).

| N° | Titre | Statut |
|---|---|---|
| [0001](0001-stack-du-front.md) | Stack, outillage et qualité du front | Proposed |
| [0002](0002-contrat-genere-depuis-le-back.md) | Types générés depuis le contrat du back (OpenAPI et JSON Schema), copie figée | Proposed |
| [0003](0003-session-du-front.md) | Session : l'uuid du joueur en `localStorage`, garde de routes (amendé le 2026-12-19, décision du propriétaire) | Accepted |
| [0004](0004-client-temps-reel.md) | Client temps réel : machine d'états, reprise, aucune règle de jeu | Proposed |
| [0005](0005-design-accessibilite-mobile.md) | Design par jetons, accessibilité, mobile d'abord, plateaux de jeu | Proposed |
| [0006](0006-deploiement-par-release.md) | Déploiement : une release publie l'image, le `deploy.sh` du back la met en ligne | Proposed |
| [0007](0007-pyramide-de-tests.md) | Pyramide de tests : composant d'abord, peu de bout en bout | Proposed |
| [0008](0008-environnement-de-developpement-docker.md) | Environnement de développement Docker et branchement sur le back | Proposed |
| [0009](0009-identite-visuelle.md) | Identité visuelle : une soirée entre amis autour d'une table (palette, illustrations, règles de dessin) | Proposed |

Une décision nouvelle = un nouvel ADR (numéro suivant) dans le même commit que le code qui l'applique.
