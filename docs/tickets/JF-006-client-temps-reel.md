# JF-006 — Client temps réel : ticket, connexion, reprise, salle en direct

**Type** : fonctionnalité. **Attend** : JB-007 (serveur temps réel, fusionné) et JB-008 (`Salle.partie`, fusionné). **Issue** : `kcharignon/jeux-front#6`. **Pour** : JF-007 et les écrans de jeu, qui parleront au même client.

## Contexte

Jusqu'ici la salle se lisait toutes les 3 secondes (JF-005). Le serveur temps réel du back (ADR 0011 du back, protocole v1 figé dans [`api/realtime/`](../../api/realtime/protocole.md)) pousse les événements : arrivée, départ, renommage, partie lancée. Ce ticket branche le front dessus, avec la **reprise après coupure** comme cas nominal (ADR 0004), et laisse la lecture régulière en **repli**.

## À faire (fait)

1. **Contrat figé au commit `962a9a2` du back** (REST et temps réel : `api/contract.json`, `api/realtime/`) ; `make api-update` fige aussi le protocole, `make api-verify` vérifie les deux empreintes. Nouveautés absorbées : `Salle.seq`, `JoueurDansSalle.id` (identifiant **public** du membre, clé de la liste ; ce n'est pas l'uuid du joueur), `Salle.partie`, `POST /api/v1/realtime/tickets`, `GET /api/v1/jeux`, `POST /api/v1/salles/{code}/parties`, sept nouveaux codes d'erreur (textes dans `fr.ts`).
2. **Client WebSocket pur** (`src/fonctionnalites/temps-reel/client.ts`, sans Vue, WebSocket et minuteries injectables) : un ticket neuf par connexion, `hello` sous 5 s, `welcome`, `ping` toutes les 25 s (coupé sans `pong` sous 10 s), `server.shutdown` (reconnexion après `reconnexionDans`), reconnexion 1 s → 30 s ±20 %, fermetures 1009 / 4002 / 4005 (on n'insiste pas), 4001 (ticket neuf), 4003 (« ferme tes autres onglets », sans boucle, « Réessayer »), 4004 / 4008 (reconnexion), 4006 (attendre). Lecteur des messages entrants (`protocole.ts`) : enveloppe et version, objets reconstruits champ par champ (un champ en trop, surtout un uuid, n'entre jamais dans l'état), type inconnu ignoré, identifiants de membre et de salle vérifiés.
3. **Suivi d'une salle** (`suiviSalle.ts`, `salleEnDirect.ts`, purs) : `room.join` avec le dernier `seq` à chaque connexion ; un instantané remplace tout ; les événements se rejouent dans l'ordre (`membre.arrive`, `membre.parti` avec nouvel hôte, `membre.renomme`, `partie.lancee`), un `seq` déjà vu est ignoré ; **un trou de `seq` ou un `ack` qui ne tombe pas juste redemande un instantané** (`room.join` sans `seq`), une seule fois à la fois ; `room.presence` donne les présents ; `PAS_DANS_LA_SALLE` / `SALLE_INTROUVABLE` arrêtent le suivi ; un refus passager redemande après 3 s ; le `membre.parti` de soi-même (depuis un autre onglet) rend la connexion.
4. **Store Pinia** (`salleDirecte.ts`) : source de la salle affichée dès qu'il a un état ; la lecture régulière REST ne sert plus que de **repli** (elle s'arrête en direct, reprend sinon, et un instantané REST plus récent rattrape le direct) ; écoute `online` et `visibilitychange` pour reprendre tout de suite.
5. **Écran de la salle** : pastille « En ligne » / « Hors ligne » (rond plein ou vide **et** un mot, jamais la couleur seule ; pas de pastille pour soi, ni quand on ne sait pas) ; bandeau « On te reconnecte… » après 2 secondes de coupure ; « Tu as trop d'onglets ouverts… » + « Réessayer » ; « Cette page est trop ancienne… » + « Recharger la page ». À `partie.lancee`, navigation vers l'écran de jeu **provisoire** `/salle/:code/jeu` (JF-007 le remplira) avec « Retour à la salle » ; la connexion continue là-bas.
6. **Proxy de développement** : `/ws` pointe désormais sur le **serveur temps réel** du back (`REALTIME_URL`, `host.docker.internal:18081`), plus sur l'API (18080). Sur le faux serveur du back (`make start-mock`) il n'y a pas de temps réel : la salle reste lue toutes les 3 secondes.

## Preuves

- **Unitaires** : client (`client.test.ts`, 33 : ouverture, battement, reconnexion et ses bornes, chaque code de fermeture, ticket refusé / limité / réseau, shutdown, arrêt) ; **protocole contre les schémas figés** (`protocole.test.ts` : les 58 exemples du back validés par Ajv puis lus ou jetés par le client, aucun champ inconnu gardé) ; suivi de salle (`suiviSalle.test.ts` : arrivée, reprise, instantané, trou, présence, refus, 4003) ; réducteur ; store et écrans avec routeur, cache et session réels (`direct.test.ts` : liste en direct sans relire la salle, pastilles, coupure courte sans bandeau, coupure longue, retour réseau, partie lancée, quitter, salle fermée, perte de place, ticket refusé) ; **conformité des faux serveurs au contrat** (`faux-serveurs.test.ts` : réponses REST contre `components.schemas`, messages du faux serveur et du client contre les schémas du protocole).
- **Bout en bout** (`e2e/salle-en-direct.spec.ts`, `page.routeWebSocket`, deux navigateurs) : arrivée, renommage et départ vus en moins de 2 s **sans relire la salle** ; coupure puis reprise avec ce qui a manqué (jamais un instantané complet, ticket neuf) ; partie lancée → écran de jeu chez les deux ; trop d'onglets ; **aucun secret dans l'adresse du WebSocket ni dans ses messages**.
- **Captures lues** (`captures/salle-direct-*`, `salle-reconnexion-*`, `salle-trop-donglets-360x640.png`, 360 × 640, 390 × 844, 1280 × 800, clair et sombre).
- `make quality` vert ; seuils de couverture non baissés.

## Points d'attention pour le back

- **Trou de `seq`** : le protocole dit « redemande avec son dernier `seq` » ; le front redemande **sans** `seq` (instantané garanti, état toujours cohérent). À confirmer que c'est voulu.
- **`ack.seq`** : le front le lit comme « le `seq` de la salle une fois les événements rejoués » ; s'il ne correspond pas à son état il redemande un instantané. Même hypothèse pour l'ordre `événements → ack → présence` (le front ne dépend pas de l'ordre de la présence).
- **Rien n'a été essayé contre le vrai serveur** : le faux serveur de test est écrit d'après `protocole.md` et validé contre les schémas, pas contre `app:realtime:run`. À faire : `make start` + `make realtime` dans le back, puis `make e2e-reel`.
- Le proxy `/ws` suppose **un second port** (18081). Une autre adresse : `REALTIME_URL`.

## Hors périmètre

Les intentions de jeu (`id`, file d'attente, `ack`), les vues de partie, le bouton « Lancer la partie » (JF-007), le retour dans une partie déjà en cours après un rechargement de la salle (JF-007), le service worker (JF-009), les types du protocole **générés** (le lecteur est écrit à la main et vérifié contre les schémas par `protocole.test.ts` ; la génération reste à décider avec JF-007).
