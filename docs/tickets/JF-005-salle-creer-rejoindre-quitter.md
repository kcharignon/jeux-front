# JF-005 — Salle : créer, rejoindre par code ou par lien, quitter, voir les joueurs

**Type** : fonctionnalité. **Attend** : **JB-006** du back fusionné (salle : `POST /api/v1/salles`, `GET /api/v1/salles/{code}`, `POST …/rejoindre`, `POST …/quitter`), le contrat figé à ce commit (JF-002) et **JF-004** (session du joueur, `errors` de `fr.ts`, `PseudoForm`). **Effort conseillé** : élevé (c'est le parcours du premier essai d'un proche).

## Contexte

Une salle est temporaire (8 h) ; un joueur n'est que dans **une salle à la fois** (en rejoindre une autre le fait quitter la précédente, atomiquement, côté back) ; 8 joueurs au plus ; code de 6 caractères sans lettres ambiguës ; pseudo unique dans une salle sans tenir compte des majuscules, des accents ni des caractères invisibles. **Le pseudo du joueur ne change jamais** ; un pseudo déjà pris se corrige **dans la salle visée** : `rejoindre` (et `creerSalle`) acceptent un `pseudo` facultatif propre à la salle, ignoré si le joueur en est déjà membre (il garde son pseudo d'origine). Pas de nouveau joueur, pas de nouvel uuid. On invite par un **lien** `{origine}/salle/K7M2QX` que le **front compose** (le back ne rend que le code).

Il n'y a pas encore de temps réel (JF-006) : la liste des joueurs se tient à jour par une **lecture régulière** de `GET /salles/{code}` (toutes les 3 s, onglet visible), retirée quand JF-006 branche le WebSocket (une seule source de vérité).

## Parcours (gestes) et appels enchaînés

| Parcours | Gestes | Appels enchaînés | Variante écartée (gestes) |
|---|---|---|---|
| **Créer et inviter**, joueur reconnu | **2** : Créer, Inviter | `POST /salles` | écran de confirmation (+1) |
| Créer et inviter, **tout premier passage** | **3** : pseudo, Créer, Inviter | `POST /joueurs` → (accueil) → `POST /salles` | |
| **Lien**, jamais venu | **2** : ouvrir, saisir le pseudo | `POST /joueurs` → `POST …/rejoindre` | écran « Rejoindre » séparé (3) |
| **Lien**, joueur reconnu, sans salle | **1** : ouvrir | `GET /moi` → `POST …/rejoindre` | confirmer (2) |
| Lien, joueur reconnu, **déjà dans cette salle** | **1** : ouvrir | `GET /moi` seul (il rend la salle complète) | |
| Lien, joueur reconnu, **dans une autre salle** | 2 : ouvrir, choisir | `GET /moi` → (choix) → `POST …/rejoindre` | silencieux (1) : on quitterait sa salle sans le dire |
| Lien, **uuid expiré** | 2 : ouvrir, valider le pseudo pré-rempli | `GET /moi` `401` → `POST /joueurs` → `POST …/rejoindre` | |
| **Code tapé** à l'accueil, joueur reconnu | 1 : saisir le code | (`GET /moi` si le cache a plus de 5 s) → `POST …/rejoindre` | |
| **Rafraîchir** dans la salle | **0** | `GET /moi` seul : **un appel** | repasser par l'accueil (+1) ; deux appels en cascade |
| **Pseudo déjà pris** (`PSEUDO_DEJA_PRIS`) | 3 : ouvrir, saisir, saisir un autre | `POST /joueurs` → `rejoindre` `409` → `rejoindre {pseudo}` (**même uuid**, aucun nouveau joueur) | recréer un joueur et changer d'uuid (même nombre de gestes, 2 appels et un orphelin de plus) |
| Salle **pleine** ou **fermée** | le panneau, puis 1 pour **Créer une salle** | `rejoindre` `409` / `404` | |
| **Quitter** | 2 : Quitter la salle, confirmer (une question courte, deux boutons : décision par défaut du 2026-12-20) | `POST …/quitter` → accueil | aucune confirmation (1) : refusé, quitter fait disparaître la salle pour un joueur seul |

## Routes du contrat utilisées

| `operationId` | Route | Réponses lues |
|---|---|---|
| `creerSalle` | `POST /api/v1/salles` (corps facultatif `PseudoFacultatifCorps` : **le front n'en envoie pas**) | `201` `Salle` ; `400` ; `401` ; `422` (seulement avec un `pseudo`) ; `429` ; `default` |
| `lireSalle` | `GET /api/v1/salles/{code}` | `200` `Salle` ; `401` ; `403` `PAS_DANS_LA_SALLE` ; `404` `SALLE_INTROUVABLE` ; `429` ; `default` |
| `rejoindreSalle` | `POST /api/v1/salles/{code}/rejoindre` (corps facultatif `{pseudo}` : **envoyé seulement pour corriger un `PSEUDO_DEJA_PRIS`**) | `200` `Salle` ; `400` ; `401` ; `404` `SALLE_INTROUVABLE` ; `409` `SALLE_PLEINE` ou `PSEUDO_DEJA_PRIS` ; `422` `PSEUDO_INVALIDE` ; `429` ; `default` |
| `quitterSalle` | `POST /api/v1/salles/{code}/quitter` | `204` toujours (membre ou non, salle existante ou non) ; `401` ; `429` ; `default` |
| (JF-004) `creerJoueur`, `lireMoi` | | |

Champs lus : `Salle.code`, `capacite`, `expireLe` (heure de fermeture affichée), `joueurs[]` (`pseudo`, `estHote`, `estMoi`) ; **clé de liste = `pseudo`** (unique dans la salle, et stable : il ne change pas dans une salle) ; « c'est moi » = `estMoi`, jamais une comparaison de pseudos, et **le pseudo affiché pour soi dans la salle est celui de `estMoi`** (il peut différer de `Moi.pseudo` après une correction). `Moi.salleCourante` (une `Salle` complète ou `null`) dit où envoyer le joueur **et** de quoi afficher la salle, sans second appel. Plafonds du contrat : 60 lectures de salle par minute par joueur, 60 pour les autres routes, **30 essais de code inconnu par 10 minutes par adresse** (un Wi-Fi partagé) ; tout `429` porte `Retry-After`.

## À faire

1. **Routes** : `/` (accueil, protégée), `/salle/:code` (protégée ; anonyme → `/pseudo?retour=/salle/<CODE>` par la garde de JF-004). Le code est **mis en majuscules** (`/salle/k7m2qx` → remplacé par `/salle/K7M2QX`) ; un code qui n'a pas la forme du contrat (6 caractères de l'alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, constante dans `src/fonctionnalites/salle/code.ts` avec un test qui la compare à la description du contrat) mène au panneau `SALLE_INTROUVABLE` **sans appel**. Brancher la règle « `salleCourante` → `/salle/<code>` » de la garde.
2. **Accueil** (`HomeView.vue`) : bouton principal **Créer une salle** ; en dessous un champ **Code de la salle** (`autocapitalize="characters"`, `autocorrect="off"`, `spellcheck="false"`, `maxlength` 6, police ≥ 16 px, espaces et tirets ignorés, majuscules) et **Rejoindre** (envoie vers `/salle/<code>` : une seule porte d'entrée). Un seul bouton principal.
3. **Arrivée dans une salle** (`RoomEntry`, fonction **pure** `resolveArrival(me, code)` testée à part) :
   1. `GET /moi` frais (cache plus vieux que 5 s → relu) ;
   2. `salleCourante.code === code` → on affiche `salleCourante` (rendue par `moi`, **aucun appel de plus** ; elle alimente `['salle', code]`) ; la lecture régulière prend le relais ; un `403 PAS_DANS_LA_SALLE` (cache périmé) invalide `moi` et recommence en 3 ;
   3. `salleCourante` nulle → `POST …/rejoindre` ;
   4. `salleCourante` autre → **panneau de choix** (« Tu es déjà dans une salle ») : **Rejoindre la salle {code}** (principal ; appelle `rejoindre`, que le back traite en quittant l'autre) / **Rester dans ma salle** (→ `/salle/<actuelle>`) ;
   5. succès → écrit `['salle', code]` et `['moi']` (`salleCourante` = la `Salle` reçue) **sans rappel**, remplace l'adresse, **déplace le focus** sur le titre de la salle.
   Seule la page, une fois chargée, envoie le `POST` : un simple `GET` de l'adresse (robot d'aperçu d'une messagerie) ne rejoint rien.
4. **Écran de la salle** (`RoomView.vue`) : code en grand (lisible à voix haute, lecteur d'écran : « K, 7, M… »), « 3 joueurs sur 8 », liste (`PlayerList` : `<bdi>` + étiquettes **Hôte** et **toi** en texte, pas en couleur seule), `On attend tes amis.` quand on est seul, **Inviter** (bouton principal), **Copier le lien**, un petit bouton rond « Copier le code » à droite du code (ajouté par JF-013), « Salle ouverte jusqu'à {heure} » (discret, décision par défaut du 2026-12-20 ; `Salle.expireLe` en heure locale du téléphone, `Intl.DateTimeFormat('fr-FR')`), **Quitter la salle** (secondaire, en bas).
5. **Inviter** (`InviteLink`) : lien = `window.location.origin + '/salle/' + code` ; `navigator.share({title, text, url})` si présent (un `AbortError` = le joueur a annulé : **pas une erreur**), sinon copie ; **Copier le lien** = `navigator.clipboard.writeText`, confirmation `room.copied` dans la zone `aria-live` ; si la copie est refusée, le lien reste affiché dans un champ en lecture seule, sélectionné, avec `room.copyByHand`. Aucun uuid, aucun pseudo dans le texte partagé.
6. **Créer** : `POST /salles` → écrit les caches, `router.replace('/salle/<code>')` ; bouton désactivé pendant l'appel (**un double toucher = une salle**).
7. **Quitter** : `POST …/quitter` ; sur `204` : `['moi']` → `salleCourante: null` **avant** de naviguer (sinon la garde renvoie dans la salle), `removeQueries(['salle', code])`, `router.replace('/')`. **Une question courte à deux boutons avant d'appeler** (« Quitter la salle ? » : **Quitter** / **Rester**, boîte `<dialog>` native, focus sur **Rester**). Échec réseau : le joueur reste, panneau avec **Réessayer**.
8. **Lecture régulière** : `useRoomQuery(code)` avec `refetchInterval: 3000` seulement si `document.visibilityState === 'visible'`, relecture au retour du focus, arrêt sur erreur du contrat, `Retry-After` suivi sur `429` (20 lectures par minute pour un plafond de 60 : marge pour deux onglets et les écritures). **Jamais de relecture d'une salle qui a répondu `404`, jamais d'appel pour un code mal formé** : le plafond des essais de code inconnu est par adresse et partagé par tout un Wi-Fi. À chaque relecture, la différence de liste alimente la zone `aria-live` polie (« Léa a rejoint la salle ») **sauf à la première lecture**.
9. **Perte de place pendant la lecture** : `404 SALLE_INTROUVABLE` → panneau + **Retour à l'accueil** (appelle `quitter` pour nettoyer, ignore son résultat, `moi` → `salleCourante: null`). `403 PAS_DANS_LA_SALLE` → on relit `moi` : une autre salle courante (un autre onglet) → on y va avec `room.moved` ; aucune → panneau `PAS_DANS_LA_SALLE`.
10. **Pseudo déjà pris** (`409 PSEUDO_DEJA_PRIS` sur `rejoindre`) : `PseudoForm` en place (texte du code sous le champ, champ vide et focalisé). À l'envoi, ADR 0003 point 8 : **le front rappelle `rejoindre` avec `{pseudo}`**, rien d'autre : pas de `POST /joueurs`, **l'uuid ne change pas**, pas d'orphelin. Succès → `sj.pseudo` prend le pseudo accepté. Autre `PSEUDO_DEJA_PRIS` → même formulaire, texte du code, champ gardé ; `PSEUDO_INVALIDE` (`422`) → texte du code sous le champ ; `SALLE_PLEINE` / `404` → panneau habituel. Un joueur déjà membre n'arrive jamais ici (idempotence) et le back ignorerait son `pseudo`.
11. **Aucune règle de salle dans un composant** : capacité, hôte, pseudo unique, expiration viennent du back ; le front ne désactive rien d'après un calcul à lui (« pleine » = la réponse `409`, pas `joueurs.length >= capacite`).

## Codes d'erreur → action (ce ticket)

| Où | Code | Ce que voit le joueur | Action |
|---|---|---|---|
| `rejoindre`, `lireSalle` | `SALLE_INTROUVABLE` | panneau (lien d'une salle fermée, code faux, code mal formé) | **Créer une salle** (principal), **Retour à l'accueil** |
| `rejoindre` | `SALLE_PLEINE` | panneau | **Réessayer** (principal), **Créer une salle** |
| `rejoindre` | `PSEUDO_DEJA_PRIS` | formulaire du pseudo en place, texte sous le champ | saisir un autre pseudo (rappel de `rejoindre {pseudo}`) |
| `rejoindre {pseudo}` | `PSEUDO_INVALIDE` | texte sous le champ, texte gardé | corriger |
| `lireSalle` | `PAS_DANS_LA_SALLE` | voir à-faire 3.2 et 9 | rejoindre à nouveau, ou suivre `moi` |
| toute route authentifiée | `TROP_DE_REQUETES` | panneau (durée de `Retry-After`, en secondes ou en minutes) | **Réessayer** actif après le délai |
| tout | `ERREUR_INTERNE`, `REQUETE_INVALIDE`, `INCONNU`, `RESEAU` | panneau | **Réessayer** (reprise seule au retour du réseau) |
| tout | `NON_AUTHENTIFIE` | traité par JF-004 (écran du pseudo, destination gardée : le lien `/salle/<code>` revient après le pseudo) | |

## États d'attente

- Arrivée par un lien : `room.joining` (« On t'installe dans la salle… ») tant que `moi` puis `rejoindre` courent ; jamais d'écran blanc ; le code de la salle est déjà affiché.
- Création : `room.creating` ; quitter : `common.pending`.
- Seul dans la salle : « On attend tes amis. » (qui, pourquoi) ; la liste se met à jour d'elle-même (lecture toutes les 3 s).
- Onglet en arrière-plan : aucune lecture ; au retour, relecture immédiate.

## Clés de `fr.ts` (nouvelles)

```
home.create            « Créer une salle »
home.codeLabel         « Code de la salle »
home.codeSubmit        « Rejoindre »
room.title             « Salle {code} »
room.count(n, max)     « 1 joueur sur 8 » / « 3 joueurs sur 8 »
room.alone             « On attend tes amis. »
room.invite            « Inviter »
room.copy              « Copier le lien »
room.copied            « Lien copié »
room.copyByHand        « Copie le lien à la main. »
room.shareText         « Rejoins-moi dans ma salle. »
room.ouverteJusqua     « Salle ouverte jusqu'à 22 h 30 »
room.quitterQuestion   « Quitter la salle ? »
room.quitterConfirmer  « Quitter »
room.quitterRester     « Rester »
room.host              « Hôte »
room.you               « toi »
room.leave             « Quitter la salle »
room.creating          « On prépare ta salle… »
room.joining           « On t'installe dans la salle… »
room.playerJoined      « {pseudo} a rejoint la salle. »
room.playerLeft        « {pseudo} a quitté la salle. »
room.moved             « Tu es maintenant dans la salle {code}. »
elsewhere.title        « Tu es déjà dans une salle »
elsewhere.body         « Tu es dans la salle {current}. Rejoindre {code} te fait quitter celle-ci. »
elsewhere.join         « Rejoindre la salle {code} »
elsewhere.stay         « Rester dans ma salle »
```

Les erreurs réutilisent la table `errors` de JF-004 ; aucun texte d'erreur nouveau.

## Clés TanStack Query

`sessionKeys.me = ['moi']` (JF-004) ; `roomKeys.detail(code) = ['salle', code]` (code en majuscules) ; mutations `['salle','creer']`, `['salle','rejoindre']`, `['salle','quitter']`. Après chaque mutation de salle : `setQueryData` sur `['moi']` et `['salle', code]` (pas de relecture inutile) ; après `quitter` : `removeQueries(['salle', code])`. Pas de nouvelle tentative automatique sur une erreur du contrat ; deux sur une coupure. Un `401` : `queryClient.clear()` (JF-004).

## Tests (composant d'abord)

- **Unitaires purs (`node`)** : `resolveArrival` (toutes les branches du point 3, y compris cache périmé), forme du code (alphabet, casse, espaces, tirets), différence de liste pour les annonces (arrivée, départ, première lecture muette), `sanitizeReturnPath` avec `/salle/<code>`.
- **Composant** (`stubApi`, routeur et stores réels, minuteries simulées) : accueil (créer = un appel même à double toucher ; code tapé → `/salle/…` en majuscules) ; **chaque ligne du tableau « Parcours »** (appels enchaînés, dans l'ordre, **aucun `POST` de trop** : un appel non prévu fait échouer) ; **chaque code d'erreur du contrat** sur la route où il peut tomber, avec ses boutons ; rafraîchissement dans la salle ; `PSEUDO_DEJA_PRIS` jusqu'au bout (`rejoindre` deux fois, la seconde avec `{pseudo}` ; **aucun `POST /joueurs`**, l'uuid stocké est inchangé, `sj.pseudo` prend le pseudo accepté, un deuxième `PSEUDO_DEJA_PRIS` et un `PSEUDO_INVALIDE` ramènent au formulaire texte gardé ; un joueur déjà membre n'envoie aucun `pseudo`) ; `Retry-After` de plusieurs minutes (essais de code inconnu) rendu en minutes ; une salle qui a répondu `404` n'est jamais relue ; lecture toutes les 3 s, **pas** en arrière-plan, `Retry-After` suivi ; annonces `aria-live` ; **Inviter** (partage natif, annulation silencieuse, copie, copie refusée) ; **Quitter** (cache `moi` mis à jour avant la navigation, pas de retour forcé dans la salle) ; salle fermée pendant la lecture ; un autre onglet change de salle (`storage` et `403`) ; **pseudo `<b>x</b>`** et pseudo de 20 caractères sans espace rendus en texte.
- **Faux back partagé** (`stubApi` et e2e) : en mémoire, fidèle au contrat (idempotence de `rejoindre`, `quitter` toujours `204`, pseudo unique sans casse, accents ni caractères invisibles, **pseudo facultatif propre à la salle et ignoré pour un membre**, 8 joueurs, hôte suivant au départ, salle supprimée avec le dernier, `Moi.salleCourante` à `null` quand la salle a expiré, `401` sur uuid inconnu, `429` avec `Retry-After`). Un test le compare aux **exemples** du contrat.
- **Bout en bout (Playwright, API simulée par `page.route` + faux back)** : (1) **lien d'invitation d'un nouveau venu** : ouvrir `/salle/K7M2QX`, saisir un pseudo, être dans la salle en **deux gestes**, voir les autres ; puis **rafraîchir** : même salle, même pseudo, aucun écran de pseudo ; (2) **lien d'un joueur reconnu** : **un geste** (ouvrir), aucun champ ; (3) **uuid expiré sur un lien** : l'écran du pseudo est pré-rempli et ramène **dans la salle du lien** ; (4) axe sans violation A/AA sur l'accueil, la salle, le panneau d'erreur et le choix « déjà dans une salle », deux thèmes, 360 px ; (5) un test à deux contextes de navigateur : le second joueur arrive, le premier le voit apparaître sans recharger (lecture régulière, minuteries du navigateur laissées libres, **jamais `waitForTimeout`**). Uuid et pseudos factices.
- **Captures lues** (mobile et bureau, clair et sombre) : accueil, salle seul / à 8 (liste longue, défilement sans masquer **Quitter la salle** ni **Inviter**), pseudo de 20 caractères, panneaux d'erreur, choix « déjà dans une salle ».

## Critères d'acceptation (gestes de joueur)

- Un ami qui n'a jamais ouvert le site touche le lien reçu, tape son pseudo : **en deux gestes il est dans la salle** et voit qui est là.
- Quelqu'un qui est déjà venu touche le lien : **un geste**, il est dans la salle, sans rien taper.
- Léa touche **Créer une salle** puis **Inviter** : le partage du téléphone s'ouvre avec le lien ; **deux gestes** depuis l'accueil.
- Léa rafraîchit la page dans la salle : elle y reste, même place, même pseudo, **sans rien faire**.
- Léa tape un pseudo déjà pris dans la salle : elle lit une phrase claire, en tape un autre, entre **sous ce nouveau pseudo** ; rien d'autre ne change pour elle (même joueur, personne ne voit un « fantôme »). Si elle rafraîchit ensuite, elle y est toujours sous ce pseudo.
- La salle est pleine : Léa lit « La salle est déjà pleine », peut réessayer ou **créer sa salle en un geste**.
- Le lien d'une salle fermée : Léa lit « Cette salle n'existe pas ou n'existe plus » et peut créer la sienne en un geste.
- Léa est dans une salle et touche le lien d'une autre : on lui demande, elle choisit ; **rien ne la sort de sa salle à son insu**.
- Un ami arrive : Léa le voit apparaître dans la liste **en moins de 5 secondes**, sans recharger ; un lecteur d'écran l'annonce.
- Léa touche **Quitter la salle** puis **Quitter** : elle est à l'accueil, et le même lien la fait revenir si la salle existe encore. Si elle touche **Rester**, rien ne change.
- Le pseudo `<b>x</b>` s'affiche tel quel, partout (liste, annonces).

## Hors périmètre

- Choisir un jeu, lancer une partie, « prêt » : JF-007.
- Temps réel (présence, départs en direct) : JF-006 ; la lecture régulière disparaît à ce moment-là.
- **Aperçu d'une salle avant de la rejoindre** (« Léa t'invite », salle pleine ou fermée vue avant de taper un pseudo) : reporté par le back, ajout compatible plus tard ; en attendant, l'écran du lien dit « Tu es invité dans la salle {code}. ».
- **Choisir un pseudo différent pour chaque salle de son propre chef** : le contrat le permet (`pseudo` facultatif), le front ne l’utilise que pour corriger un `PSEUDO_DEJA_PRIS` à l’arrivée. Renommer le joueur : JF-012. Expulser, nommer la salle : voir la feuille de route.
- Retrouver sa place depuis un autre navigateur ou appareil (le navigateur intégré d'une messagerie compte comme un autre navigateur) ; un joueur fantôme laissé par un autre navigateur est traité par le back (présence), pas par le front.

## Mise en œuvre (2026-12-20, branche `feat/jf-005-salles`)

Le ticket est fait. Contrat figé au commit `f992064` du back (7 routes). Noms du code (français, sans accent, sauf termes techniques) :

| Cadrage | Code |
|---|---|
| `room/code.ts` | `src/fonctionnalites/salle/code.ts` (JF-004) |
| `resolveArrival` | `src/fonctionnalites/salle/arrivee.ts` (`resoudreArrivee`) + `useArrivee.ts` (le déroulé : `moi` frais, afficher / rejoindre / choisir / pseudo pris / erreur) |
| `useRoomQuery` et mutations | `src/fonctionnalites/salle/requetes.ts` (`useSalleRequete`, `useCreerSalleMutation`, `useRejoindreSalleMutation`, `useQuitterSalleMutation`) |
| annonces `aria-live` | `annonces.ts` (`annoncesDeDifference`, pure) |
| `InviteLink` | `invitation.ts` (`inviter`, `copierLien`, `lienInvitation`) |
| heure de fermeture | `heure.ts` (« 22 h 30 », heure locale du téléphone) |
| `HomeView`, `RoomView`, `PlayerList` | `AccueilView.vue`, `SalleView.vue` (+ `EcranSalle.vue`, `ListeJoueurs.vue`, `CodeSalle.vue`, `ChoixSalle.vue`, `ErreurSalle.vue`) |

Décisions prises à la mise en œuvre :

- **Une seule porte d'entrée** : « Rejoindre » avec un code tapé ouvre `/salle/<code>`, comme le lien. Un code mal formé n'appelle jamais le back.
- **La scène de fond n'apparaît qu'à plusieurs** ; seul, l'illustration d'attente. Jamais deux grandes pièces à l'écran.
- **Lecture régulière arrêtée sur toute réponse d'erreur du back** (404, 403) ; elle continue sur coupure du réseau et suit `Retry-After` sur 429 ; elle est en pause quand l'onglet est caché et repart au retour.
- **`PSEUDO_DEJA_PRIS` se lit sous le champ** (comme `PSEUDO_INVALIDE`) ; `rejoindre` est rappelé avec `{pseudo}`, rien d'autre.
- **Contrat** : `PseudoFacultatifCorps.pseudo` est `string | null` obligatoire dans les types générés ; le front n'envoie aucun corps tant qu'il n'a pas de pseudo à corriger.
- Le focus va sur le titre de la salle à l'arrivée ; la boîte « Quitter la salle ? » met le focus sur **Rester**.

Preuves : `src/fonctionnalites/salle/parcours.test.ts` (composants avec routeur, stores, cache et garde réels : chaque ligne du tableau « Parcours », chaque code d'erreur, lecture toutes les 3 s, onglet caché, `Retry-After`, salle fermée, autre onglet, annonces, inviter, quitter), `e2e/salle.spec.ts` (lien d'un nouveau venu et d'un joueur reconnu, uuid expiré, créer-inviter-quitter, deux navigateurs, axe à 360 px dans les deux thèmes), et `e2e/reel.spec.ts` (`make e2e-reel`) : le **vrai back**, trois navigateurs, de la création au départ, et la correction d'un pseudo pris. Captures lues : `captures/salle-*.png`, `captures/accueil-salle-*.png`.
