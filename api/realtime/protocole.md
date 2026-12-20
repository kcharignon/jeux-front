# Protocole temps réel — version 1

**Statut : figé par JB-007 (étape 2, 2026-12-20).** Le back possède ce contrat (ADR 0005) ; le front en fige une copie à un commit précis (`docs/realtime/schemas/` et `docs/realtime/examples/`, rejoués par les tests des deux dépôts). Ne rien implémenter qui s'écarte de ce document sans le modifier d'abord, dans le même commit. Décisions : [ADR 0003](../adr/0003-temps-reel-serveur-autoritaire.md), [0005](../adr/0005-protocole-temps-reel-et-contrat.md), [0007](../adr/0007-identite-et-sessions.md), [0011](../adr/0011-evenements-de-salle-entre-api-et-temps-reel.md).

Ce document couvre la **connexion et la salle** (JB-007) puis, plus bas, les **parties** (`game.*`, JB-017) : les messages d'un jeu ont leurs schémas dans `docs/realtime/schemas/` (enveloppes) et `docs/realtime/schemas/games/{jeu}/` (vue et actions du jeu). Premier jeu : « Dessine des mots » (`dessine-des-mots`).

## En une minute

```text
1. REST  : POST /api/v1/salles/{code}/rejoindre  (ou créer, ou GET)  →  Salle { …, seq: 3 }
2. REST  : POST /api/v1/realtime/tickets                              →  { ticket, expireDans: 30 }
3. WS    : ouvrir wss://soiree-jeux.kantin.eu/ws
4. C → S : hello { ticket }                                           (dans les 5 secondes)
5. S → C : welcome { version, heureServeur, pingSecondes, silenceMaxSecondes }
6. C → S : room.join { code, seq: 3 }                                 (id: "c1")
7. S → C : (room.event seq 4, 5 …  ou  room.snapshot)  puis  ack { seq } (id: "c1")  puis  room.presence
8. S → C : room.event / room.presence au fil de l'eau
```

Le front n'a **aucun trou** entre sa lecture REST (étape 1) et le direct : `room.join` reprend à `seq + 1`.

## Transport

- `wss://soiree-jeux.kantin.eu/ws` (en développement : `ws://localhost:18081/ws`). Un message = une trame **texte** JSON UTF-8, **16 Kio au plus**. Une trame binaire est refusée.
- L'en-tête `Origin` doit être celui du front (`https://soiree-jeux.kantin.eu`, ou l'adresse de développement), sinon la poignée de main est refusée.
- **L'uuid du joueur n'est jamais envoyé ici**, ni dans l'adresse, ni dans un en-tête : seul le **ticket** l'est, dans `hello`. Un ticket est un secret à usage unique : ne le journalise pas, ne le garde pas, n'en demande un nouveau qu'à chaque (re)connexion.
- Le serveur n'accepte que la version `v: 1`.

## Enveloppe

Tout message est un objet JSON avec exactement ces champs (aucun autre : un champ inconnu est refusé).

| Champ | Sens |
|---|---|
| `v` | Version du protocole : l'entier `1`. |
| `type` | Nom stable du message, en minuscules, points pour les familles (`room.join`). |
| `id` | Choisi par le client pour une **intention** (1 à 64 caractères `A-Za-z0-9_-`) : le serveur le répète dans `ack` ou `error`. Sert d'accusé et d'idempotence. |
| `seq` | Numéro de l'événement de salle (`room.event` seulement), croissant, **sans trou**, par salle. |
| `payload` | Objet borné par le schéma du `type`. |

## Messages

Un fichier de schéma par message : `docs/realtime/schemas/{type}.json` (JSON Schema 2020-12, briques communes dans `commun.json`) ; exemples valides et invalides : `docs/realtime/examples/{type}/`.

| Sens | Type | Rôle |
|---|---|---|
| C → S | `hello` | Premier message, dans les 5 s : le ticket. |
| S → C | `welcome` | Ticket accepté : version, heure du serveur, rythme du battement de cœur. |
| C → S | `room.join` | Suivre une salle dont on est membre ; `seq` = dernier événement connu. `id` obligatoire. |
| C → S | `room.leave` | Ne plus suivre une salle (**ne quitte pas** la salle : c'est `POST …/quitter`). `id` obligatoire. |
| S → C | `room.snapshot` | La salle entière pour CE joueur (`estMoi` calculé pour lui) et les membres présents ; **remplace** tout état local de cette salle. |
| S → C | `room.event` | Un changement de salle, avec son `seq` : `membre.arrive`, `membre.parti` (avec le successeur si c'était l'hôte), `membre.renomme`, `partie.lancee` (l'hôte a lancé une partie : `jeu`, `partieId`), `partie.terminee` (la partie est finie : la salle est libre, `partieId`). L'instantané `room.snapshot` porte la `partie` en cours de la salle (ou `null`). |
| S → C | `room.presence` | Liste complète des membres connectés en ce moment (état éphémère, jamais rejoué, pas de `seq`). |
| S → C | `ack` | L'intention de même `id` est traitée ; pour `room.join`, porte le `seq` courant. |
| S → C | `error` | L'intention de même `id` est refusée (`id` absent si le message était illisible). |
| C → S | `ping` | Le client vérifie que la ligne vit (`id` obligatoire). |
| S → C | `pong` | Réponse à `ping` (même `id`). |
| C → S | `game.join` | Suivre la partie que joue la salle (`partieId`, lu dans `Salle.partie`). `id` obligatoire. Réponse : `game.snapshot`, `game.dessin` (si un dessin existe), puis `ack` (avec le `seq` courant). |
| C → S | `game.leave` | Ne plus suivre une partie (ne la quitte pas). `id` obligatoire. |
| C → S | `game.action` | Une action du joueur dans la partie suivie : `choisir_mot`, `deviner`, `dessiner`. `id` obligatoire (clé d'idempotence). Réponse : `ack` ou `error`. |
| S → C | `game.snapshot` | La partie entière vue par CE membre ; **remplace** tout état local de la partie. |
| S → C | `game.event` | Un événement de la partie, avec le `seq` de l'action qui l'a produit : tracé en direct, résultat de SA tentative, « X a trouvé ». |
| S → C | `game.dessin` | Le dessin déjà fait, rejoué à la jonction. |
| S → C | `server.shutdown` | Arrêt annoncé : fermeture 1001 dans un instant, reconnexion après `reconnexionDans` secondes. |

### Codes d'erreur (`error.payload.code`)

Les mêmes codes stables, en majuscules et en français, que l'API REST : le front les traduit, on ne reformule jamais le code.

| Code | Quand |
|---|---|
| `REQUETE_INVALIDE` | Message illisible, hors schéma ou type inconnu (le message n'a aucun effet). |
| `PAS_DANS_LA_SALLE` | `room.join` pour une salle dont le joueur n'est pas membre. |
| `SALLE_INTROUVABLE` | `room.join` pour un code inconnu ou expiré. |
| `TROP_DE_REQUETES` | Débit dépassé (20 messages par seconde, rafale de 40) ; le message est ignoré. |
| `VERSION_NON_SUPPORTEE` | `v` différent de 1 après `hello` (avant `hello`, c'est la fermeture 4002). |
| `PARTIE_INTROUVABLE` | `game.join` pour une partie inconnue ou que la salle du joueur ne joue pas ; `game.action` dans une partie qu'on ne suit pas (faire `game.join` d'abord). |
| `ACTION_ILLEGALE` | `game.action` refusée par les règles (pas le bon moment, pas le bon joueur, hors des bornes). Rien n'a changé. |
| `PAS_DEVINEUR` | `deviner` par le dessinateur, ou par quelqu'un qui n'est plus dans la partie. |
| `PARTIE_TERMINEE` | `game.action` dans une partie finie. |
| `ERREUR_INTERNE` | Défaut du serveur ; le message n'a pas été traité, réessayer plus tard. |

### Codes de fermeture

La plage 4000–4999 est la nôtre. Le client **ne se reconnecte pas** sur 1009, 4002, 4005 (bug du client ou front trop ancien) et se reconnecte avec attente croissante sur les autres.

| Code | Nom | Quand | Que fait le front |
|---|---|---|---|
| 1000 | normal | Le client ferme. | — |
| 1001 | arrêt du serveur | Après `server.shutdown`. | Se reconnecter après `reconnexionDans` s plus un peu d'aléa. |
| 1009 | message trop gros | Trame de plus de 16 Kio. | Corriger le client. |
| 4001 | `TICKET_INVALIDE` | Ticket mal formé, inconnu, déjà utilisé ou expiré. | Demander un ticket neuf (REST) et se reconnecter ; si REST répond 401, le joueur est inconnu : retour à l'accueil. |
| 4002 | `VERSION_NON_SUPPORTEE` | `v` différent de 1 dans le premier message. | Proposer de recharger la page. |
| 4003 | `TROP_DE_CONNEXIONS` | 8 connexions déjà ouvertes pour ce joueur. | Dire « ferme tes autres onglets » ; ne pas boucler. |
| 4004 | `HELLO_ATTENDU` | Premier message qui n'est pas `hello`, ou aucun `hello` dans les 5 s. | Se reconnecter. |
| 4005 | `MESSAGE_INVALIDE` | Avant `hello` : trame binaire, JSON illisible ou hors schéma. | Corriger le client. |
| 4006 | `TROP_DE_REQUETES` | Débit dépassé de façon répétée. | Attendre, puis se reconnecter. |
| 4008 | `SILENCE` | Rien reçu du client pendant `silenceMaxSecondes`. | Se reconnecter. |

## Règles

1. **Le serveur fait autorité.** Le joueur vient du ticket, **jamais d'un message** : aucun champ du client ne désigne qui il est. Aucun message du serveur ne contient l'uuid d'un joueur ni un ticket ; un membre est désigné par son **identifiant public** (`id` de `JoueurDansSalle`, 8 caractères), le même que dans l'API REST.
2. **Idempotence.** Une intention rejouée (même `id`, même contenu) a le même effet qu'une seule et reçoit le même accusé. `room.join` répété renvoie de nouveau l'état à jour.
3. **Reprise sans trou.** Le client garde le `seq` du dernier événement appliqué. Un `room.event` dont le `seq` n'est pas `dernier + 1` est un trou : le client renvoie `room.join` avec son dernier `seq` ; le serveur rejoue les événements manquants (jusqu'à 500 gardés par salle) ou, si le client est trop en retard ou en avance, envoie un `room.snapshot` qui **remplace** l'état local. Un `seq` déjà vu est ignoré.
4. **Ordre de `room.join`.** Réponse dans cet ordre : les `room.event` manquants **ou** un `room.snapshot`, puis `ack` (même `id`, avec le `seq` courant), puis `room.presence`. Si `seq` est absent, le serveur envoie toujours un `room.snapshot`.
5. **Présence.** Un membre est présent s'il a au moins une connexion qui suit la salle. `room.presence` est envoyé à tous les suiveurs à chaque connexion ou déconnexion ; il n'est pas écrit au journal. Le front grise les membres absents.
6. **Départ de la salle.** Quand un membre quitte la salle (REST), tous reçoivent `membre.parti` ; **ses** connexions reçoivent aussi cet événement puis ne reçoivent plus rien de cette salle. La salle qui expire ou se vide n'envoie plus rien : `room.join` répond `SALLE_INTROUVABLE`.
7. **Battement de cœur.** Le client envoie `ping` toutes les `pingSecondes` (25) et ferme la connexion s'il ne reçoit pas `pong` dans les 10 s. Le serveur envoie aussi des trames de contrôle WebSocket ; sans rien reçu du client pendant `silenceMaxSecondes` (60), il ferme avec 4008.
8. **Plafonds.** 16 Kio par message, 20 messages par seconde (rafale de 40), 8 connexions par joueur. Dépassement : `error TROP_DE_REQUETES` (le message est ignoré), puis fermeture 4006 au 20ᵉ message refusé de la connexion. `GET /sante` répond `204` (vérification de Docker, pas du protocole).
9. **Heure du serveur.** `welcome.heureServeur` sert à régler les comptes à rebours (jeux chronométrés) : le client calcule l'écart avec son horloge et ne se fie jamais à elle seule.
10. **Évolution.** Champ facultatif ou nouveau type de message = compatible (le client ignore un `type` qu'il ne connaît pas ; le serveur répond `REQUETE_INVALIDE` à un type inconnu). Tout autre changement = nouvelle version `v` et période de double service. Les schémas interdisent les champs inconnus : ajouter un champ, c'est modifier le schéma, donc le contrat, dans le même commit que le code.

## Parties (`game.*`)

Une partie est lancée par l'hôte (REST : `POST /api/v1/salles/{code}/parties`) ; la salle l'annonce par `room.event` `partie.lancee` (et la porte dans `Salle.partie`), puis `partie.terminee` quand elle est finie. Tant qu'elle dure, chaque joueur de la salle (et les spectateurs arrivés après) la suit par `game.join` ; le joueur n'a besoin de rien d'autre que de l'identifiant de la partie.

1. **La vue est la vérité.** `game.snapshot` donne tout ce que CE membre a le droit de savoir (`vue`, schéma `games/dessine-des-mots/vue.json`) et **remplace** l'état local. Il est renvoyé après chaque action qui change l'état, jamais après un simple tracé. `game.event` illustre (animation, « X a trouvé ») mais le client ne reconstruit jamais l'état à partir des événements.
2. **Rien de secret ne sort.** Le mot n'est que dans la vue du dessinateur (phase `dessin`) et, à `revelation`, dans celle de tous ; les trois mots proposés que dans la vue du dessinateur pendant le choix ; `mesTentatives` que les siennes (`tentative.resultat` ne va qu'à son auteur) ; pour les autres, `joueurs[].aTrouve` dit seulement QUI a trouvé. Un test de bout en bout lit tous les messages des trois clients et cherche le mot.
3. **Le dessin** n'est pas dans la vue (trop gros pour une trame de 16 Kio) : `vue.dessinCompte` donne le nombre d'actions de la manche. À la jonction le serveur envoie `game.dessin` (des morceaux dans l'ordre, `depuis` = place du premier) ; ensuite chaque action arrive en direct dans `game.event` `dessin.action` (`index` = sa place). Le client ajoute une action seulement si son `index` est le nombre d'actions qu'il a ; sinon, ou si un snapshot annonce un `dessinCompte` différent du sien (hors changement de manche), il refait `game.join`.
4. **Le temps** est une échéance dans la vue (`vue.echeanceMs`, millisecondes depuis 1970, heure du serveur) ; le client règle son compte à rebours sur `echeanceMs - heureServeurMs` (`game.snapshot`), jamais sur son horloge seule. C'est le serveur qui dit que le temps est écoulé (la phase change dans un `game.snapshot`, à 250 ms près).
5. **Reprise.** Après une coupure, une reconnexion ou un trou : `game.join` à nouveau (il n'y a pas de `seq` à fournir). Réponse : `game.snapshot` + `game.dessin` + `ack` ; rien n'est perdu puisque la vue est entière. Un `game.join` répété remplace le précédent.
6. **Actions.** `game.action {partieId, type, donnees}` : `choisir_mot {mot}` (le dessinateur, pendant `choix`, parmi `vue.propositions` ; sans choix à temps, le premier mot est pris d'office), `deviner {texte}` (60 caractères au plus ; casse, accents et traits d'union sont indifférents), `dessiner {…}` (le dessinateur, pendant `dessin` ; `trait`, `forme`, `remplir`, `annuler`, bornes de `games/dessine-des-mots/dessin.json` ; au plus 500 points par trait, 4 000 points et 400 actions par manche). Le client n'envoie jamais `temps_ecoule` ni qui il est : le joueur vient du ticket. Débit : celui de la connexion (20 messages par seconde) ; le front envoie au plus 10 morceaux de trait par seconde.
7. **Quitter.** Quitter la salle (REST) fait sortir le joueur de la partie ; à moins de deux joueurs la partie s'arrête sur le classement du moment (`vue.phase: "fin"`) et la salle est libre (`partie.terminee`).

## Reconnexion (conseil pour le front)

Coupure ou `server.shutdown` : attendre 1 s, puis 2, 4, 8… jusqu'à 30 s, avec ±20 % d'aléa ; à chaque essai, **un nouveau ticket** (`POST /api/v1/realtime/tickets`), `hello`, `welcome`, puis `room.join` avec le dernier `seq` appliqué, et `game.join` si une partie était suivie. Dès la reconnexion réussie, remettre l'attente à 1 s. Un téléphone qui se rallume suit le même chemin : l'écran montre l'état d'avant, puis se met à jour sans rien demander à la personne.

## Exemples

Les exemples de messages valides (`valide-*.json`) et invalides (`invalide-*.json`), un dossier par type, vivent dans `docs/realtime/examples/` ; ils sont rejoués par `tests/Architecture/ProtocoleTempsReelTest.php` côté back **et** par les tests du front. Pour valider à la main : tout validateur JSON Schema 2020-12 convient, en enregistrant le préfixe `https://soiree-jeux.kantin.eu/schemas/realtime/v1/` sur le dossier `docs/realtime/schemas/`.
