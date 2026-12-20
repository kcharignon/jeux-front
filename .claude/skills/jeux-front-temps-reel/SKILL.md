---
name: jeux-front-temps-reel
description: Écrire, tester ou diagnostiquer le client WebSocket de `jeux-front` : machine d'états de connexion, ticket et `hello`, reprise après coupure (séquence, instantané), intentions idempotentes, état de la salle et de la partie, faux serveur de test, comportement sur téléphone (écran verrouillé, réseau qui change), vue privée d'un plateau. À utiliser pour tout ticket JF-006 à JF-008 ou toute modification de `src/fonctionnalites/temps-reel/`.
---

# jeux-front-temps-reel — le client WebSocket

Décisions : ADR 0004 (client), et côté back ADR 0003 et 0005 (`../jeux-back/docs/adr/`). Le contrat du protocole est **celui du back** (`../jeux-back/docs/realtime/`, figé ici dans `api/realtime/`) : tu ne l'inventes pas, tu le lis. Un message qui manque se demande au back (dis-le dans ta PR), il ne s'improvise pas côté front.

## 1. Le modèle mental

- **Le serveur fait autorité.** Le client envoie des **intentions** et reçoit des **événements numérotés** (`seq`) et des **instantanés** de **sa** vue. Il n'invente ni résultat, ni tour, ni tirage.
- **La reprise est le cas nominal** : un téléphone perd souvent sa connexion. Le joueur ne recharge jamais la page pour que ça remarche.
- **Un seul module**, `src/fonctionnalites/temps-reel/`, parle au WebSocket ; les composants lisent un store et appellent des actions.

## 2. Organisation (JF-006, fait)

| Élément | Rôle |
|---|---|
| `protocole.ts` | les messages du protocole v1 : constructeurs des messages du client, **lecteur** des messages du serveur (`lireMessageServeur` : enveloppe et version vérifiées, objets reconstruits champ par champ, champ en trop jeté, type inconnu ignoré, identifiants de membre et de salle vérifiés) |
| `client.ts` (pur, sans Vue) | `ClientTempsReel` : ticket, `hello`, `welcome`, battement de cœur, reconnexion (1 s → 30 s, ±20 %), fermetures, `server.shutdown`, `reveiller()` ; WebSocket et minuteries injectables (`SocketLike`) |
| `suiviSalle.ts` + `salleEnDirect.ts` (purs) | suivre UNE salle : `room.join` avec le dernier `seq`, rejeu des événements, instantané, trou, présence, refus ; le réducteur d'événements est pur et idempotent |
| `salleDirecte.ts` (Pinia) | le store que les écrans regardent : salle, présents, connexion, bandeau (après 2 s), écoute de `online` et `visibilitychange` |
| `instance.ts` | ce que le monde extérieur fournit : adresse `/ws`, `WebSocket`, ticket (`definirTempsReel`, installé par `main.ts`, rien en test) |
| `tests/faux-temps-reel.ts`, `tests/faux-websocket.ts`, `e2e/faux-temps-reel.ts` | faux serveur fidèle au protocole (branché sur le faux back REST), faux WebSocket en mémoire, pont `routeWebSocket` de Playwright |
| `tests/schemas.ts` | les schémas figés du back compilés (Ajv) : les exemples du back, les messages du client et ceux des faux serveurs sont validés contre eux |

Pas encore là (JF-007) : les intentions de jeu (`id`, file d'attente, `ack`) et les vues de partie.

## 3. Comportement exigé

1. **Ouverture** : demander un ticket (REST, à usage unique, jamais gardé), ouvrir `wss://` sur le même hôte, envoyer `hello` (le ticket seul) dans le **premier message**, sous 5 s ; puis `room.join` avec le dernier `seq` de la salle. Le ticket n'est jamais dans l'adresse ; l'uuid du joueur n'est jamais envoyé sur le WebSocket (le ticket, demandé en REST avec `Authorization`, le remplace).
2. **Reprise** : à chaque reconnexion, un ticket neuf et `room.join` avec le dernier `seq` (`hello` ne porte que le ticket). Les événements manquants s'appliquent dans l'ordre ; un **instantané remplace entièrement** l'état local. Un `seq` déjà vu est ignoré ; un trou : `room.join` **sans** `seq` (instantané assuré), une seule fois à la fois, **jamais réparer localement**.
3. **Reconnexion** : attente exponentielle plafonnée avec aléa ; déclenchée aussi par `visibilitychange` (retour au premier plan), `online`, et l'absence de message au-delà du ping attendu (connexion morte sans fermeture). Un refus définitif (4002 version non supportée, 4005, 1009) arrête la connexion ; 4003 (trop de connexions) aussi, avec « Ferme les autres onglets » et « Réessayer ». Dans tous ces cas la lecture régulière REST prend le relais : rien ne se cache au joueur.
4. **Intentions** : `id` UUID unique par intention, état « en attente » jusqu'à `ack` ou `error`, **renvoi avec le même `id`** après reconnexion (idempotence). **Aucun résultat optimiste** : l'interface peut afficher « envoyé », pas « joué ». File d'attente bornée ; au-delà, refuser proprement.
5. **`server.shutdown`** : reconnexion douce, sans message d'erreur au joueur.
6. **Pendant une coupure** : bandeau discret « On te reconnecte… » après 2 secondes de coupure (jamais en un clignotement), qui disparaît seul ; la salle gardée reste affichée, les pastilles « en ligne » s'effacent (on ne sait plus) ; la lecture régulière REST (3 s) reprend en repli ; les actions de jeu seront désactivées jusqu'à la vue rafraîchie.
7. **Annonces** : les événements importants (changement de tour, fin de partie, joueur parti / revenu) alimentent une région `aria-live` polie ; aucun son ni vibration sans réglage activé.
8. **Rien du contenu des messages n'est journalisé** (il peut contenir une main cachée), ni ticket, ni pseudo ; les rapports d'erreur sont des codes.

## 4. Vue privée et plateaux

- Un plateau reçoit **la vue du joueur** et rien d'autre ; il ne reconstruit jamais l'état des autres joueurs.
- Ne jamais afficher, même une fraction de seconde, ce qui est privé (pas de « flash » de la main d'un autre à l'arrivée d'un instantané) : le store remplace atomiquement.
- Un événement privé destiné à un autre joueur n'arrive jamais ; si un message inattendu arrive, il est compté et ignoré (jamais affiché).
- Désactiver un bouton d'après les « actions possibles » publiées par le serveur est permis ; recalculer la légalité soi-même ne l'est pas.

## 5. Tests

- **Machine d'états** : unitaire pur (`client.test.ts`, faux WebSocket, **minuteries simulées**) : chaque transition, backoff, reconnexion au retour au premier plan, connexion morte, refus définitif.
- **Reprise** : faux serveur qui coupe la connexion au milieu d'une séquence, renvoie un trou, renvoie un instantané : l'état final est celui du serveur, aucune intention n'est jouée deux fois (même `id`).
- **Concordance du contrat** (`protocole.test.ts`, `faux-serveurs.test.ts`) : chaque exemple du back est validé contre son schéma, puis lu (valide) ou refusé / jeté (invalide) par le client ; les faux serveurs ne disent rien que le contrat n'autorise.
- **Composant** : plateau + faux serveur : vue → rendu, clic → intention, bandeau de reconnexion, annonces `aria-live`.
- **Bout en bout (peu)** : deux contextes de navigateur dans une même salle, un tour joué ; **coupure réseau simulée** (mode hors ligne du navigateur) puis reprise sans geste ; WebKit pour la reprise (Safari gère différemment le retour au premier plan).
- Jamais de `waitForTimeout` ni de `sleep` réel.

## 6. Diagnostiquer

« Le plateau ne bouge plus » : la connexion est-elle `live` ? le dernier `seq` reçu avance-t-il ? un trou a-t-il déclenché une reprise ? « Ça saute en revenant sur l'application » : `visibilitychange` est-il branché ? le ticket est-il redemandé à chaque ouverture ? « Mon coup est joué deux fois » : l'intention renvoyée a-t-elle gardé son `id` ? « Je vois la main de l'autre » : un instantané ou un événement a-t-il été appliqué sans passer par la vue du joueur ? (à signaler au back, c'est une fuite).
