# JF-004 — Session du joueur : pseudo, uuid en `localStorage`, garde de routes, `401`

**Type** : fonctionnalité (premier écran branché au back). **Attend** : **JB-005** du back fusionné (identité par uuid : `POST /api/v1/joueurs`, `GET /api/v1/moi`), et le contrat figé à ce commit par JF-002 (`make api-update ref=<sha>`) ; dépend aussi de JF-001 (squelette) et JF-003 (composants `Ui*`, `fr.ts`, test de voix). **Effort conseillé** : élevé (la sécurité de l'uuid et l'ordre entre onglets se jouent ici).

## Contexte

ADR 0003 (décision du propriétaire du 2026-12-19) : pas de JWT, pas de cookie. Le joueur choisit un **pseudo** ; le back crée un joueur et rend **une fois** son **uuid v7** ; le front le garde en `localStorage` et l'envoie en `Authorization: Bearer`. Au rafraîchissement, l'uuid suffit à retrouver le joueur et son pseudo d'origine, **même si le joueur retape un autre pseudo** : avec un uuid valide, le front ne redemande pas de pseudo, et le back garde de toute façon le pseudo d'origine d'un joueur déjà membre (le `pseudo` facultatif de `rejoindre` est alors ignoré). Le contrat (relu et accepté côté front le 2026-12-19) : `docs/api/openapi.json` du back (`creerJoueur` → `JoueurCree`, `lireMoi` → `Moi`).

L'uuid est un **secret**. Ce ticket pose le stockage, le middleware, la fin de session sur `401`, la garde de routes et l'écran « Choisis ton pseudo ». Créer ou rejoindre une salle, c'est JF-005.

## Parcours (gestes) et appels enchaînés

Un **geste** = ouvrir, toucher, ou « saisir » (taper et valider) ; même règle que `docs/principes-produit.md` §1.1.

| Parcours | Gestes | Appels enchaînés | Variante écartée |
|---|---|---|---|
| Premier passage : ouvrir le site, choisir son pseudo | 1 (saisir) | `POST /joueurs` | aucune demande de e-mail ni de mot de passe |
| Rafraîchir la page, joueur connu, sans salle | **0** | `GET /moi` → accueil | redemander le pseudo (+1) |
| Rafraîchir la page, joueur connu, dans une salle | **0** | `GET /moi` (rend la salle complète) → `/salle/<code>` : **un seul appel** | passer par l'accueil (+1) ; `moi` puis `GET /salles/{code}` (deux appels) |
| Revenir après 8 h : `401` | 1 (valider, pseudo pré-rempli par `sj.pseudo`) | `GET /moi` → `401` → `POST /joueurs` | retaper le pseudo (+1 saisie) |
| Deux onglets ouverts en même temps au premier passage | 0 de plus | un seul `POST /joueurs` gagne (verrou, écriture « si absent ») ; l'autre onglet adopte l'uuid gagnant | deux pseudos demandés |
| Lien `/salle/<code>` sans uuid | voir JF-005 (2 gestes en tout) | `POST /joueurs` puis `POST …/rejoindre` | |

Un joueur reconnu **ne voit jamais** l'écran du pseudo. C'est ce qui couvre « retrouver sa connexion même si le pseudo tapé est différent » : le pseudo d'origine vient du back (`GET /moi`).

## Routes du contrat utilisées

| `operationId` | Route | Sécurité | Réponses lues |
|---|---|---|---|
| `creerJoueur` | `POST /api/v1/joueurs` `{pseudo}` | aucune (**pas d'`Authorization`**) | `201` `JoueurCree {id, pseudo, expireLe}` ; `400` `REQUETE_INVALIDE` ; `422` `PSEUDO_INVALIDE` ; `429` `TROP_DE_REQUETES` (+ `Retry-After`) ; `default` `ErreurInattendue` |
| `lireMoi` | `GET /api/v1/moi` | `Authorization: Bearer <uuid>` | `200` `Moi {pseudo, salleCourante: Salle \| null}` (sans `id` ni `expireLe`) ; `401` `NON_AUTHENTIFIE` ; `429` ; `default` |

Plafonds annoncés par le contrat (valeurs de départ) : 30 créations de joueur par minute par adresse, 60 lectures de salle par minute par joueur, 60 par minute pour les autres routes authentifiées ; tout `429` porte `Retry-After`. Toutes les réponses sont `no-store`.

L'uuid n'est rendu que par `JoueurCree` : le front **ignore** `JoueurCree.expireLe` (repoussé sans prévenir : « ne pas s'y fier à l'écran ») et **ne garde `id` qu'en `localStorage`** (le `mutationFn` l'écrit et ne rend que le pseudo).

## À faire

1. **`src/features/session/storage.ts`** (pur, sans Vue, `// @vitest-environment node` pour ses tests) : clés `sj.joueur` (uuid) et `sj.pseudo` (dernier pseudo accepté par le back : création du joueur, ou correction d'un pseudo pris dans JF-005) ; `readPlayerId()`, `adoptPlayerId(candidate)` **« si absent »** (n'écrit que si rien n'est stocké, rend la valeur gagnante : c'est ce qui départage deux onglets), `clearPlayerId()`, `readLastPseudo()`, `writeLastPseudo()` ; chaque accès dans un `try/catch` avec repli en mémoire ; verrou `navigator.locks` quand il existe (lecture-création-écriture du premier passage).
2. **Middleware du client REST** (`src/api/auth.ts`, accroche posée par JF-002) : lit l'uuid dans `storage` **à chaque requête**, l'ajoute en `Authorization: Bearer` à toute requête vers `/api/` **sauf** `POST /api/v1/joueurs` et `GET /api/v1/health` ; n'ajoute rien vers une autre origine. Sur `401` de code `NON_AUTHENTIFIE` : appelle **une seule fois** `session.forgetPlayer()` même si plusieurs requêtes échouent ensemble. Sur tout autre statut ou une coupure : ne touche pas à l'uuid. Jamais de rejeu automatique d'une requête.
3. **Store Pinia `session`** : `status` (`unknown` | `anonymous` | `player`), reflet de `storage` ; `forgetPlayer()` (sur un `401` : efface `sj.joueur`, `queryClient.clear()`, vide les stores, route vers le pseudo en gardant la destination, **garde** `sj.pseudo` pour le pré-remplir et affiche le texte de `NON_AUTHENTIFIE`) ; écoute `window` `storage` (uuid effacé ou changé ailleurs → caches vidés, garde rejouée).
4. **`src/features/session/queries.ts`** : clés `sessionKeys.me = ['moi']` (`staleTime` 30 s) ; `useMeQuery()` (rend `Moi` tel que le contrat le donne : ni `id` ni `expireLe`) ; `useCreatePlayerMutation()` dont le **`mutationFn` adopte l'uuid (« si absent »), écrit `sj.pseudo` et ne rend que `{pseudo}`** (l'`id` ne passe ni par `data` de mutation ni par un cache), puis `setQueryData(['moi'], {pseudo, salleCourante: null})` sans appel de plus. Pas de nouvelle tentative automatique sur une erreur du contrat (4xx) ; deux sur une coupure réseau.
5. **`src/router/guard.ts`** : fonction **pure** `decideRoute(session, me, to)` (table de l'ADR 0003, point 7) + installation dans le routeur ; première navigation : attend `GET /moi` si un uuid existe (écran neutre, « On te retrouve… » après 400 ms pour éviter le clignotement) ; `router.replace` partout. La règle « salle courante → `/salle/<code>` » est écrite et testée ici, branchée par JF-005 (la route n'existe pas encore).
6. **`src/features/session/returnPath.ts`** (pur) : `sanitizeReturnPath(raw)` n'accepte qu'une route interne connue (`/`, puis `/salle/<code>` quand JF-005 la déclare, code en majuscules de l'alphabet du contrat) ; tout le reste → `/`. **Jamais** d'adresse complète, de `//`, de schéma, de `..`.
7. **Écran `/pseudo`** (`PseudoView.vue` + `PseudoForm.vue`, réutilisable par JF-005) : une décision, un champ, un bouton principal visible sans défiler à 360 px ; pré-rempli par `sj.pseudo` ; `autocomplete="nickname"`, `autocapitalize="words"`, `maxlength` en **points de code** (pas en unités UTF-16 : un pseudo d'émojis), police ≥ 16 px ; normalisation locale légère (début et fin, espaces répétés) **pour valider**, mais le pseudo qui fait foi est celui du back ; bouton désactivé tant que la requête court (**un double toucher = un seul `POST /joueurs`**) ; reconnu → redirigé. Affiche `invitedTo` quand `retour` est une salle.
8. **Accueil provisoire** (`HomeView.vue`, complété par JF-005) : « Salut {pseudo} ». Tout pseudo s'affiche en `{{ }}` dans un `<bdi>`, jamais en `v-html`.
9. **Table `errors` de `fr.ts` complète** (les 9 codes du schéma nommé `CodeErreur` + `RESEAU` + `INCONNU`), typée `Record<CodeErreur | 'RESEAU' | 'INCONNU', ErrorText>` : un code de plus dans le contrat fait échouer `vue-tsc`. Fonction `errorText(error)` : code connu → son texte ; code inconnu ou statut sans code → `INCONNU` ; échec réseau → `RESEAU`. Le texte de `TROP_DE_REQUETES` prend la **durée** de `Retry-After` : « {n} secondes » jusqu'à 90 s, « {n} minutes » au-delà (le plafond des essais de code inconnu peut valoir plusieurs minutes). Les textes sont ceux de `docs/principes-produit.md` §4 (à recopier à l'identique ; le test de voix les contrôle).
10. **Contrôle du contrat généré** (suite de JF-002) : vérifier que `Moi.salleCourante` est typé `Salle | null` (et non optionnel), que `CodeErreur` donne une union de littéraux, que les réponses `default` (`ErreurInattendue`) sont typées comme erreurs par `openapi-fetch`, que `format: uuid` / `date-time` sont des `string`, que le corps de `creerSalle` et `rejoindreSalle` est facultatif (`body?`). Écart avec ce ticket → demande au back, pas de contournement à la main.

## Codes d'erreur → action (ce ticket)

| Où | Code | Ce que voit le joueur | Action |
|---|---|---|---|
| `POST /joueurs` | `PSEUDO_INVALIDE` | texte sous le champ, texte tapé gardé, curseur dedans | corriger |
| `POST /joueurs` | `TROP_DE_REQUETES` | panneau (décompte `Retry-After`) | **Réessayer** actif après le délai |
| `POST /joueurs` | `REQUETE_INVALIDE`, `ERREUR_INTERNE`, `INCONNU` | panneau | **Réessayer** (le champ reste rempli) |
| tout appel | échec réseau (`RESEAU`) | panneau ; reprise seule au retour du réseau (`online`) | **Réessayer** |
| `GET /moi`, tout appel authentifié | `NON_AUTHENTIFIE` | écran du pseudo, texte du code, pseudo pré-rempli ; jamais si aucun uuid n'existait | choisir son pseudo |
| `GET /moi` | `TROP_DE_REQUETES`, `ERREUR_INTERNE`, réseau | **uuid gardé** ; panneau sur l'écran neutre | **Réessayer** |

## États d'attente

- Démarrage avec uuid : écran neutre ; après 400 ms, « On te retrouve… ». Sans uuid : aucun appel, aucun écran d'attente.
- Envoi du pseudo : bouton désactivé (`aria-busy`), texte `common.pending` (« Un instant… »).
- `429` : le texte dit combien de secondes ; le bouton se réactive seul.
- Jamais de spinner sans phrase.

## Clés de `fr.ts` (nouvelles)

```
session.loading        « On te retrouve… »
pseudo.title           « Choisis ton pseudo »
pseudo.label           « Ton pseudo »
pseudo.invitedTo       « Tu es invité dans la salle {code}. »
pseudo.submit          « Continuer »
pseudo.submitJoin      « Rejoindre la salle »
home.hello             « Salut {pseudo} »
common.pending         « Un instant… »
common.retry           « Réessayer »
common.backHome        « Retour à l'accueil »
errors.<CODE>          { happened, safe, action }  (11 entrées : voir principes-produit §4)
```

## Clés TanStack Query

`sessionKeys.me = ['moi']`. Mutation `creerJoueur` (sans clé de cache). **Aucune clé ne contient l'uuid** et aucune donnée en cache ne le contient.

## Tests (composant d'abord)

- **Unitaires purs (`node`)** : `storage` (écriture « si absent » : un uuid déjà là n'est jamais écrasé ; repli en mémoire si `localStorage` jette ; clés exactes), `sanitizeReturnPath` (liste d'adresses piégées : `//evil.test`, `https://…`, `/salle/../x`, `javascript:`, code trop long), `decideRoute` (toute la table de l'ADR, **sans boucle de redirection**), `errorText` (tous les codes + inconnu + réseau).
- **Composant** (`stubApi`, routeur et stores réels) : écran du pseudo (pré-remplissage, validation en points de code, double toucher = un appel, `201` → uuid stocké + cache sans `id` + redirection, chaque code de l'enum du contrat et le réseau) ; démarrage (`/moi` `200` ; `401` → uuid effacé, caches vidés, écran du pseudo avec texte, **un seul traitement pour deux `401` simultanés** ; `429` / `5xx` / coupure → **uuid conservé**) ; événement `storage` (uuid effacé ou changé dans un autre onglet) ; première création concurrente (un `storage` arrive pendant le `POST` : l'onglet adopte le gagnant, n'écrase rien).
- **Secret** : après un parcours complet, l'uuid est absent de `document.body`, de l'adresse, des appels à `console.*` et du cache de requêtes sérialisé ; `Authorization` n'est envoyé qu'aux adresses `/api/`.
- **XSS** : un pseudo `<b>x</b>` ou `"><img src=x onerror=…>` (rendu par un faux back) s'affiche tel quel, en texte, sans nœud créé.
- **Texte** : le test de voix passe sur `errors` et les nouvelles clés (15 mots, pas de « vous », pas de « ! », pas d'impératif en « -ez », pas de mot interdit) ; la durée de `TROP_DE_REQUETES` (`Retry-After` 7 → « 7 secondes », 540 → « 9 minutes »).
- **Bout en bout (Playwright, un seul fichier, API simulée par `page.route` avec un faux back qui tient l'uuid)** : (1) premier passage, **rafraîchissement** (aucun écran de pseudo, `GET /moi` envoyé avec l'uuid, `Authorization` seulement vers `/api/`) ; (2) uuid devenu inconnu → écran du pseudo pré-rempli, uuid effacé ; (3) **stockage** (ADR 0003, point 11) : `localStorage` ne contient **que** `sj.joueur` et `sj.pseudo`, `sessionStorage`, cookies et IndexedDB ne contiennent rien qui ressemble à l'uuid, l'uuid n'apparaît dans aucune adresse visitée ni aucune sortie `console` ; (4) axe sans violation A/AA sur `/pseudo` dans les deux thèmes, à 360 px ; (5) les mêmes tests à deux onglets **dans un même contexte** : le second onglet suit le premier. Uuid factices seulement.
- **Captures lues** : `/pseudo` et accueil provisoire, mobile et bureau, clair et sombre ; un pseudo de 20 caractères sans espace, un pseudo avec émojis.

## Critères d'acceptation (gestes de joueur)

- Léa ouvre le site pour la première fois, tape « Léa » et touche **Continuer** : elle voit « Salut Léa ». **Un seul geste**, aucun e-mail ni mot de passe.
- Léa rafraîchit la page : elle voit toujours « Salut Léa », **sans rien retaper**.
- Léa revient le lendemain : on lui redemande son pseudo, **déjà écrit** ; un geste.
- Léa ouvre le site dans deux onglets : un seul pseudo est demandé, les deux onglets la montrent sous le même nom.
- Léa tape `<b>x</b>` comme pseudo : elle lit `<b>x</b>`, en gras nulle part.
- Le réseau coupe au démarrage : elle lit « On n'arrive pas à joindre le site » et touche **Réessayer** ; **son pseudo n'est pas oublié**.
- Un proche qui lirait par-dessus son épaule, ou une capture d'écran, ne montre **jamais** l'uuid.

## Hors périmètre

- Créer, rejoindre, quitter une salle, le lien d'invitation : JF-005.
- Renommer un joueur : refusé par le back à l’époque (décision par défaut du 2026-12-20), **possible depuis JB-013 : voir JF-012**. Un pseudo pris à l’arrivée se corrige **dans une salle** (JF-005).
- Retrouver sa place depuis un autre navigateur ou appareil.
- Présence, déconnexion des autres joueurs, WebSocket : JF-006.

## Mise en œuvre (2026-12-20, branche `feat/jf-004-session-uuid`)

Le ticket est fait. Les noms de ce document sont ceux du cadrage (en anglais) ; le code suit la règle « français sans accent, sauf termes techniques » :

| Cadrage | Code |
|---|---|
| `src/features/session/storage.ts` | `src/fonctionnalites/session/stockage.ts` (`lireIdJoueur`, `adopterIdJoueur`, `effacerIdJoueur`, `lireDernierPseudo`, `ecrireDernierPseudo`) |
| middleware `src/api/auth.ts` | `src/api/auth.ts` (`creerMiddlewareAuth`) |
| store `session` | `src/fonctionnalites/session/session.ts` (`useSessionStore`, `oublierJoueur`) |
| `queries.ts` | `src/fonctionnalites/session/requetes.ts` (`useMoiRequete`, `useCreerJoueurMutation`) |
| `guard.ts` / `decideRoute` | `src/router/garde.ts` (`decideRoute`, `installerGarde`, `rejouerGarde`) |
| `returnPath.ts` | `src/fonctionnalites/session/cheminRetour.ts` |
| `PseudoView` + `PseudoForm` | `src/vues/PseudoView.vue` + `src/composants/PseudoFormulaire.vue` |
| `errorText` | `src/i18n/erreurs.ts` (`texteErreur`) |
| accueil provisoire | `src/vues/AccueilView.vue` |

Ajouts : `src/fonctionnalites/session/installer.ts` (branche middleware, garde, écouteur `storage`), `demarrage.ts` (premier `GET /moi`), `src/api/queryClient.ts`, `PanneauErreur.vue`, `EcranDemarrage.vue`, `NonTrouveView.vue`, faux back en mémoire `tests/faux-back.ts` (partagé avec `e2e/faux-back.ts`).

Décisions prises à la mise en œuvre :

- **Un seul bouton principal par écran** : sur une erreur, le bouton « Réessayer » du panneau est secondaire et le décor disparaît, pour que le message et « Continuer » restent visibles sans défiler à 360 × 640.
- **Verrou de double toucher** posé dans `PseudoView` (le bouton désactivé ne suffit pas : deux événements peuvent arriver dans le même instant).
- **Autre onglet qui change de joueur** : `resetQueries()` puis garde rejouée (les écrans montrent le nouveau joueur).
- Pas de « Changer de pseudo » à ce moment-là (décision par défaut du 2026-12-20) ; **inversée par le propriétaire le jour même : JF-012**.

Preuves : tests unitaires (stockage, chemin de retour, pseudo, garde sans boucle, erreurs), composants avec routeur, stores et cache réels (`parcours.test.ts`, 30 cas : double toucher, `401` simultanés traités une fois, `429` / `5xx` / coupure qui gardent l'uuid, `storage`, création concurrente, XSS, uuid absent de la page, de l'adresse, de la console et du cache), bout en bout (`e2e/session.spec.ts` : rafraîchissement, uuid inconnu, stockage, axe à 360 px, deux onglets, WebKit). Captures lues : `captures/pseudo-*.png`, `captures/accueil-*.png`.
