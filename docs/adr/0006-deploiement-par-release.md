# 0006 — Déploiement : une release publie l'image, le `deploy.sh` du back la met en ligne

- **Statut** : Proposed
- **Date** : 2026-12-19
- **Liens** : `../jeux-back/docs/adr/0009-deploiement-et-hebergement-partage.md`

## Contexte

Le front est une SPA statique. L'infrastructure (compose, bordure, scripts de déploiement, sauvegardes) vit dans le dépôt back, qui possède aussi l'hébergement partagé avec un autre projet.

## Décision

1. **Une release GitHub déploie** : tag `vX.Y.Z` sur `main` (jamais `latest`). Le workflow refuse un tag qui n'est pas une version, un commit absent de `main`, une CI rouge.
2. **L'image est construite par la CI**, jamais sur le serveur : un serveur web statique minimal, publié sur GHCR avec l'étiquette de la version. **Aucun nom de domaine, secret ni identifiant dans l'image.**
3. **La mise en ligne** appelle `deploy.sh front vX.Y.Z` du dépôt back, sur le serveur, avec contrôle de santé et retour automatique à la version précédente. Cette étape attend **l'approbation du propriétaire** (environnement GitHub `production`).
4. **Compatibilité** : un front déployé doit fonctionner avec le back de la version précédente et de la suivante (ADR 0009 du back) ; un changement de contrat cassant sort d'abord côté back, compatible.
5. **Une seule release du front à la fois** ; le service worker ne recharge pas une partie en cours (ADR 0005).
6. En-têtes de sécurité et CSP : posés par la bordure et par le serveur statique (ADR 0005 pour la liste) ; `make deploy-smoke` du back les vérifie.

## Conséquences

- Positives : un seul endroit pour l'infrastructure ; le front se déploie sans toucher à l'autre projet.
- Négatives : le front dépend du script de déploiement du back.
- Garde-fou : job CI « image Docker (build et fumée) », `make deploy-smoke` côté back.

## Alternatives écartées

- Hébergement statique séparé (CDN) → deuxième fournisseur, CORS et en-tête `Authorization` (requêtes de pré-vérification) à régler.
- Déploiement par l'agent sans approbation → décision du propriétaire.
