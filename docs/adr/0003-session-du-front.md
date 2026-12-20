# 0003 — Session : l'uuid du joueur en `localStorage`, garde de routes

- **Statut** : Accepted (décision du propriétaire, 2026-12-19). **Amende la proposition du même jour** (jeton d'accès en mémoire + cookie `HttpOnly` de rafraîchissement), qui est remplacée : voir « Alternatives écartées ». Le numéro et le plan de cet ADR ne changent pas.
- **Date** : 2026-12-19
- **Liens** : `../jeux-back/docs/adr/0007-identite-et-sessions.md` (amendé en parallèle par le back), `../jeux-back/docs/api/openapi.json` (routes `creerJoueur`, `lireMoi`, `creerSalle`, `rejoindreSalle` ; contrat relu et accepté côté front le 2026-12-19), [0002](0002-contrat-genere-depuis-le-back.md), [0004](0004-client-temps-reel.md), tickets [JF-004](../tickets/JF-004-session-joueur-par-uuid.md) et [JF-005](../tickets/JF-005-salle-creer-rejoindre-quitter.md)

## Contexte

Les joueurs sont des proches sans compte : un **pseudo**, c'est tout. Tout est temporaire (une salle vit 8 h, un joueur aussi, repoussées tant qu'il est actif). Le propriétaire a tranché le 2026-12-19 : **pas de JWT, pas de cookie de rafraîchissement**. Le back crée un joueur par `POST /api/v1/joueurs` et rend **une seule fois** (réponse `JoueurCree`, aucune autre réponse ne le contient) son identifiant **uuid v7** ; le front le garde dans le `localStorage` et l'envoie en `Authorization: Bearer <uuid>`. Au rafraîchissement de la page, un seul appel (`GET /api/v1/moi`, réponse `Moi` : pseudo et salle courante **complète**, ou `null`) suffit à retrouver le joueur, son pseudo d'origine et sa salle. Le pseudo du joueur ne change jamais ; un pseudo déjà pris dans une salle se corrige **dans cette salle** (champ facultatif `pseudo` de `rejoindreSalle`), sans nouveau joueur.

L'uuid est donc **un secret** (c'est le seul justificatif) et il est **lisible par tout script qui s'exécute dans la page** : c'est le prix choisi pour un rafraîchissement sans geste et une API sans état. Ce document dit comment on le garde, où il ne doit jamais apparaître, et ce que fait le front quand le back ne le reconnaît plus.

## Décision

1. **Le justificatif est l'uuid v7** rendu par `POST /api/v1/joueurs`. Il vit en `localStorage` sous la clé `sj.joueur`. La seule autre clé du front est `sj.pseudo` (dernier pseudo accepté par le back, à la création du joueur ou à la correction d'un pseudo pris, pour pré-remplir ; **pas un secret**). Aucune autre clé sans ADR.
2. **L'uuid ne sort jamais de `Authorization: Bearer`** vers `/api` de la même origine. Un seul middleware du client REST l'ajoute, à toute requête `/api`, **sauf** `POST /api/v1/joueurs` et `GET /api/v1/health`. Il n'est **jamais** : affiché, dans une adresse (page, redirection, `Location`, partage), dans le corps d'une requête, dans un message WebSocket (le ticket WebSocket est demandé en REST, ADR 0004), dans un journal, `console`, rapport d'erreur, attribut ou texte du DOM, ni dans le cache TanStack : `Moi` ne le contient pas, et le `mutationFn` de `POST /joueurs` l'écrit en `localStorage` puis ne rend que le pseudo (il ne passe ni par `data` de mutation, ni par un cache). Les traces et captures de test n'utilisent que des uuid factices.
3. **`localStorage` est la source de vérité**, lue à chaque requête ; le store Pinia `session` n'en est qu'un reflet réactif (`inconnu` → `anonyme` | `joueur`), jamais une copie autoritaire. Tout accès est dans un `try/catch` ; si le navigateur refuse l'écriture, repli **en mémoire** sans message technique (le rafraîchissement redemandera un pseudo).
4. **Plusieurs onglets, un seul joueur.** Le même navigateur = le même joueur (deux joueurs = fenêtre privée ou autre navigateur ; en test, deux contextes Playwright).
   - L'écriture de l'uuid se fait **« si absent »** : `adopter(candidat)` n'écrit que si rien n'est stocké et rend la valeur gagnante, sous un verrou `navigator.locks` quand il existe. Si deux onglets créent un joueur en même temps, **un seul uuid gagne** ; l'autre onglet adopte le gagnant et abandonne le sien (un joueur orphelin, sans salle, expire seul). L'uuid stocké n'est jamais remplacé tant que le back ne l'a pas déclaré inconnu (`401`) : il est alors effacé d'abord, puis un nouveau est adopté.
   - L'événement `storage` suit les autres onglets : uuid effacé ou changé ailleurs → caches vidés, garde rejouée.
   - `403 PAS_DANS_LA_SALLE` sur la lecture d'une salle dont on se croyait membre (un autre onglet a rejoint une autre salle) → on invalide `moi` et on replace le joueur ; pas d'erreur affichée si la salle courante a changé.
5. **Démarrage et ouverture d'un lien** : pas d'uuid → anonyme, **aucun appel**. Un uuid → `GET /api/v1/moi` (clé `['moi']`) : `200` donne le pseudo et `salleCourante` (la `Salle` complète, ou `null` : le back garantit `null` si la salle a expiré ou si le joueur a expiré) ; ce même appel prolonge la vie du joueur côté back. Le front **ne se fie pas à `expireLe`** (il est repoussé sans prévenir).
6. **`401 NON_AUTHENTIFIE` (n'importe quel appel) est la seule fin de session.** Traitement unique même si dix requêtes échouent ensemble : effacer `sj.joueur`, vider tous les caches (TanStack, état du temps réel), garder `sj.pseudo`, mener à « Choisis ton pseudo » **en gardant la destination**, avec le texte du code `NON_AUTHENTIFIE` si un uuid existait. **Jamais de rejeu automatique** de la requête ni de création silencieuse d'un nouveau joueur. Un `429`, un `5xx`, un statut inattendu ou une erreur réseau **ne touchent pas à l'uuid** : écran d'attente ou « Réessayer » (`Retry-After` suivi pour `429`).
7. **Garde de routes.** Une route est protégée par défaut ; `meta.public` l'ouvre (`/design`, `/pseudo`, la page 404).

   | Situation | Résultat (`router.replace`, jamais `push`) |
   |---|---|
   | anonyme, route protégée | `/pseudo?retour=<chemin>` |
   | joueur sur `/pseudo` | `/`, ou `/salle/<code>` s'il a une salle courante |
   | joueur avec salle courante sur `/` | `/salle/<code>` |
   | joueur, `/salle/<code>` | la page s'occupe de rejoindre ou de lire (JF-005) |

   `retour` n'accepte **qu'un chemin interne connu** (`/` ou `/salle/<code valide>`) : tout autre contenu retombe sur `/` (pas de redirection ouverte). La garde attend `moi` seulement à la première navigation de la visite.
8. **Pseudo déjà pris** (`409 PSEUDO_DEJA_PRIS` sur `rejoindre`) : le front redemande un pseudo et **rappelle `rejoindre` avec `{pseudo}`**, propre à cette salle. **L'uuid ne change pas, aucun nouveau joueur n'est créé, aucun joueur orphelin ni fantôme n'est laissé.** Un joueur déjà membre garde toujours son pseudo d'origine (le back ignore le `pseudo` envoyé) : le front n'envoie un `pseudo` qu'après un `PSEUDO_DEJA_PRIS`. Le pseudo corrigé est écrit dans `sj.pseudo`.
9. **Changer de pseudo : à tout moment, même dans une salle** (décision du propriétaire du 2026-12-20, elle remplace « pas de Changer de pseudo après coup », ticket JF-012). `PUT /api/v1/moi/pseudo` remplace le pseudo du joueur ET celui qu’il porte dans sa salle (tout ou rien) et rend le joueur à jour : le front remplace ses caches avec la réponse, sans second appel. Un pseudo pris par un autre membre (`409 PSEUDO_DEJA_PRIS`) ne change rien. Dans `Salle.joueurs`, le pseudo n’est plus une clé durable : le front s’appuie sur la place (l’ordre d’arrivée ne bouge pas) et sur `estMoi`. Un pseudo déjà pris **à l’arrivée** se corrige toujours dans la salle visée (point 8).
10. **Le ticket WebSocket** (ADR 0004) est demandé juste avant chaque connexion, à usage unique, jamais gardé.

## Conséquences

- Positives : rafraîchissement et retour par un lien sans aucun geste ; plus de jeton court, de rotation, de rafraîchissement unique ni de cookie côté front ; une seule pièce à garder (l'uuid) ; même comportement en développement (une origine, ADR 0008) et en production.
- Négatives / coûts : **tout script injecté dans la page lit l'uuid**. Compensations : CSP stricte (`script-src 'self'`, `connect-src 'self' wss://…` : un script ne peut pas l'envoyer ailleurs ; liste dans `CLAUDE.md`, ADR 0006), aucun `v-html` / `innerHTML` / `eval` sur une donnée de joueur, aucun script tiers, dépendances auditées, vie courte (8 h) et identité sans valeur durable (un pseudo). L'uuid ne se révoque pas côté client : « oublier » est local, l'ancien joueur expire seul. **L'identité vit dans le navigateur** : un autre navigateur, un onglet privé ou le navigateur intégré d'une application de messagerie est un autre joueur (son ancien pseudo peut y apparaître « déjà pris » : c'est lui-même, resté dans la salle).
- Garde-fou : tests unitaires de l'écriture « si absent », du repli et de la garde ; tests de composant du `401` unique, de l'événement `storage` et du chemin de retour ; **test de bout en bout** : l'uuid est le **seul secret** stocké, jamais affiché ni envoyé ailleurs que dans `Authorization` vers `/api` (voir JF-004).

## Alternatives écartées

- **Jeton d'accès en mémoire + cookie `HttpOnly` de rafraîchissement + rotation** (proposition initiale de cet ADR) → écartée par le propriétaire le 2026-12-19 : plus protectrice contre le vol par script, mais lourde (rafraîchissement unique, cookie, `SameSite`, CORS) pour une identité de 8 h sans compte.
- **uuid en `sessionStorage`** → perdu à la fermeture de l'onglet : un lien rouvert ne retrouve plus le joueur.
- **uuid dans l'adresse** (lien d'invitation, redirection, WebSocket) → fuite dans l'historique, les journaux et les aperçus de messagerie ; le **code de salle** suffit à inviter.
- **Renommer le joueur (`PATCH /moi`) ou remplacer l’uuid pour corriger un pseudo pris** → le renommage existe désormais (`PUT /moi/pseudo`, point 9) ; remplacer l’uuid reste interdit : un pseudo pris à l’arrivée se corrige par le `pseudo` facultatif de `rejoindre`, sans nouvel uuid.
- **Recréer silencieusement un joueur sur `401`** → un joueur qui revient après 8 h se retrouverait sous un pseudo qu'il n'a pas choisi, et un pseudo déjà pris le bloquerait sans explication.
