# 0003 — Session : jeton en mémoire, cookie de rafraîchissement, garde de routes

- **Statut** : Proposed
- **Date** : 2026-12-19
- **Liens** : `../jeux-back/docs/adr/0007-identite-et-sessions.md`

## Contexte

Les joueurs sont des invités (pseudo, pas de mot de passe) : l'identité est une session que le back crée et fait vivre. Un jeton dans le stockage du navigateur est lisible par n'importe quel script injecté.

## Décision

1. **Le jeton d'accès (court) vit en mémoire** dans le store Pinia `session` : jamais `localStorage`, `sessionStorage` ni cookie lisible par script. Un test de bout en bout vérifie qu'aucun stockage du navigateur ne contient de jeton.
2. **Au chargement de la page**, la garde de routes demande un rafraîchissement : le cookie `HttpOnly` du back est échangé contre un jeton neuf, puis le profil est lu. Sans cookie valide, la session est anonyme.
3. **Un seul rafraîchissement à la fois** : dix requêtes en `401` simultanées n'en déclenchent qu'un, puis sont rejouées une fois. Seul un `401` du rafraîchissement met fin à la session ; un `429`, un `5xx` ou une erreur réseau la laissent telle quelle (délai d'attente croissant avant de redemander, `Retry-After` suivi).
4. **Entrer comme invité** : pseudo (et code de salle ou lien d'invitation) → le back crée l'identité et pose le cookie. Le front ne stocke **que** un indice booléen de session et le dernier pseudo saisi (pour le pré-remplir), dans `localStorage`, toujours dans un `try/catch`.
5. **Garde de routes** : une route est protégée par défaut ; `meta.public` l'ouvre à tous (page d'accueil, catalogue de design). Un anonyme qui ouvre un lien d'invitation est mené à « Choisis ton pseudo », puis **ramené dans la salle du lien** (la redirection n'accepte qu'un chemin du site, jamais une adresse complète).
6. **Fermer la session** efface tout ce que le front garde pour le joueur (store de session, état du temps réel, caches de requêtes) ; les autres onglets suivent par l'événement `storage`.
7. **Le ticket WebSocket** (ADR 0004) est demandé juste avant chaque connexion, à usage unique, jamais gardé.

## Conséquences

- Positives : surface réduite contre le vol de jeton ; reprise de session invisible pour le joueur.
- Négatives : un rechargement de page repasse par le rafraîchissement.
- Garde-fou : test de bout en bout du stockage, tests de la garde et du rafraîchissement unique.

## Alternatives écartées

- Jeton en `localStorage` → lisible par tout script injecté.
- Jeton dans l'adresse du WebSocket → fuite dans les journaux.
