---
name: jeux-front-temps-reel
description: Écrire, tester ou diagnostiquer le client WebSocket de `jeux-front` : machine d'états de connexion, ticket et `hello`, reprise après coupure (séquence, instantané), intentions idempotentes, état de la salle et de la partie, faux serveur de test, comportement sur téléphone (écran verrouillé, réseau qui change), vue privée d'un plateau. À utiliser pour tout ticket JF-006 à JF-008 ou toute modification de `src/realtime/`.
---

# jeux-front-temps-reel — le client WebSocket

Décisions : ADR 0004 (client), et côté back ADR 0003 et 0005 (`../jeux-back/docs/adr/`). Le contrat du protocole est **celui du back** (`../jeux-back/docs/realtime/`, figé ici dans `api/realtime/`) : tu ne l'inventes pas, tu le lis. Un message qui manque se demande au back (dis-le dans ta PR), il ne s'improvise pas côté front.

## 1. Le modèle mental

- **Le serveur fait autorité.** Le client envoie des **intentions** et reçoit des **événements numérotés** (`seq`) et des **instantanés** de **sa** vue. Il n'invente ni résultat, ni tour, ni tirage.
- **La reprise est le cas nominal** : un téléphone perd souvent sa connexion. Le joueur ne recharge jamais la page pour que ça remarche.
- **Un seul module**, `src/realtime/`, parle au WebSocket ; les composants lisent un store et appellent des actions.

## 2. Organisation (à créer par JF-006)

| Élément | Rôle |
|---|---|
| `connection.ts` (pur, sans Vue) | la machine d'états et le transport : `idle → requesting-ticket → connecting → authenticating → live`, puis `reconnecting` et `closed` ; minuteries injectées pour les tests |
| `protocol.generated.ts` | types **générés** depuis les JSON Schema figés (jamais écrits à la main) |
| `decode.ts` | enveloppe, version, type ; type inconnu ignoré ; charge utile validée pour les types connus |
| `store.ts` (Pinia) | état de connexion, dernier `seq` par salle et par partie, vue de la salle, vue de la partie, intentions en attente |
| `actions.ts` | `joinRoom`, `leaveRoom`, `sendAction(intention)` |
| `__tests__/fakeServer.ts` | faux serveur WebSocket qui rejoue les **exemples du back** et simule coupures, trous de séquence et refus |

## 3. Comportement exigé

1. **Ouverture** : demander un ticket (REST, à usage unique, jamais gardé), ouvrir `wss://` sur le même hôte, envoyer `hello` (ticket + derniers `seq`) dans le **premier message**. Le ticket n'est jamais dans l'adresse ; l'uuid du joueur n'est jamais envoyé sur le WebSocket (le ticket, demandé en REST avec `Authorization`, le remplace).
2. **Reprise** : à chaque reconnexion `hello` porte les derniers `seq`. Les événements manquants s'appliquent dans l'ordre ; un **instantané remplace entièrement** l'état local. Un trou de `seq` ou un doublon : redemander la reprise, **jamais réparer localement**.
3. **Reconnexion** : attente exponentielle plafonnée avec aléa ; déclenchée aussi par `visibilitychange` (retour au premier plan), `online`, et l'absence de message au-delà du ping attendu (connexion morte sans fermeture). Un refus définitif (`VERSION_NON_SUPPORTEE`, ticket refusé de façon répétée) mène à `closed` avec un écran clair (« Recharge la page », une action).
4. **Intentions** : `id` UUID unique par intention, état « en attente » jusqu'à `ack` ou `error`, **renvoi avec le même `id`** après reconnexion (idempotence). **Aucun résultat optimiste** : l'interface peut afficher « envoyé », pas « joué ». File d'attente bornée ; au-delà, refuser proprement.
5. **`server.shutdown`** : reconnexion douce, sans message d'erreur au joueur.
6. **Pendant une coupure** : bandeau discret « On te reconnecte… » après environ 2 secondes, qui disparaît seul ; les actions de jeu sont désactivées jusqu'à la vue rafraîchie.
7. **Annonces** : les événements importants (changement de tour, fin de partie, joueur parti / revenu) alimentent une région `aria-live` polie ; aucun son ni vibration sans réglage activé.
8. **Rien du contenu des messages n'est journalisé** (il peut contenir une main cachée), ni ticket, ni pseudo ; les rapports d'erreur sont des codes.

## 4. Vue privée et plateaux

- Un plateau reçoit **la vue du joueur** et rien d'autre ; il ne reconstruit jamais l'état des autres joueurs.
- Ne jamais afficher, même une fraction de seconde, ce qui est privé (pas de « flash » de la main d'un autre à l'arrivée d'un instantané) : le store remplace atomiquement.
- Un événement privé destiné à un autre joueur n'arrive jamais ; si un message inattendu arrive, il est compté et ignoré (jamais affiché).
- Désactiver un bouton d'après les « actions possibles » publiées par le serveur est permis ; recalculer la légalité soi-même ne l'est pas.

## 5. Tests

- **Machine d'états** : unitaire pur (`// @vitest-environment node`), **minuteries simulées** : chaque transition, backoff, reconnexion au retour au premier plan, connexion morte, refus définitif.
- **Reprise** : faux serveur qui coupe la connexion au milieu d'une séquence, renvoie un trou, renvoie un instantané : l'état final est celui du serveur, aucune intention n'est jouée deux fois (même `id`).
- **Concordance du contrat** : chaque exemple du back est décodé (valide) ou refusé (invalide).
- **Composant** : plateau + faux serveur : vue → rendu, clic → intention, bandeau de reconnexion, annonces `aria-live`.
- **Bout en bout (peu)** : deux contextes de navigateur dans une même salle, un tour joué ; **coupure réseau simulée** (mode hors ligne du navigateur) puis reprise sans geste ; WebKit pour la reprise (Safari gère différemment le retour au premier plan).
- Jamais de `waitForTimeout` ni de `sleep` réel.

## 6. Diagnostiquer

« Le plateau ne bouge plus » : la connexion est-elle `live` ? le dernier `seq` reçu avance-t-il ? un trou a-t-il déclenché une reprise ? « Ça saute en revenant sur l'application » : `visibilitychange` est-il branché ? le ticket est-il redemandé à chaque ouverture ? « Mon coup est joué deux fois » : l'intention renvoyée a-t-elle gardé son `id` ? « Je vois la main de l'autre » : un instantané ou un événement a-t-il été appliqué sans passer par la vue du joueur ? (à signaler au back, c'est une fuite).
