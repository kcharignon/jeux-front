# 0004 — Client temps réel : machine d'états, reprise, aucune règle de jeu

- **Statut** : Proposed
- **Date** : 2026-12-19
- **Liens** : `../jeux-back/docs/adr/0003-temps-reel-serveur-autoritaire.md`, `../jeux-back/docs/adr/0005-protocole-temps-reel-et-contrat.md`, skill `/jeux-front-temps-reel`

## Contexte

Un téléphone perd souvent sa connexion : écran verrouillé, changement d'application, passage du Wi-Fi à la 4G. Le joueur ne doit jamais avoir à « recharger pour que ça remarche ». Le serveur fait autorité ; le client ne devine rien.

## Décision

1. **Un seul module** (`src/fonctionnalites/temps-reel/`, comme les autres fonctionnalités) parle au WebSocket. Aucun composant n'ouvre de connexion. Il expose un store (état, vue de la salle, vue de la partie) et des actions (`join`, `leave`, `sendAction`).
2. **Machine d'états de connexion** (JF-006) : `inactif → connexion → connecte`, puis `attente` (reconnexion : 1 s, 2, 4… jusqu'à 30 s, ±20 % d'aléa, ticket neuf à chaque essai) et `abandonne` (refus définitif : version non supportée, message invalide, trop de connexions). Ce que voit l'écran (`connexion`, `direct`, `reconnexion`, `abandon`) s'en déduit. Chaque transition est testée.
3. **Ouverture** : demander un ticket (REST), ouvrir `wss://…/ws`, envoyer `hello` (le ticket seul, protocole v1) dans le premier message, sous 5 s. Ni ticket ni uuid du joueur dans l'adresse (le ticket est demandé en REST avec `Authorization`, ADR 0003).
4. **Reprise** : à chaque reconnexion, `room.join` porte le dernier `seq` de la salle (`hello` ne porte que le ticket) ; le serveur renvoie les événements manquants ou un instantané. **Un instantané remplace entièrement l'état local** de la salle ou de la partie. Un trou de séquence déclenche un nouveau `room.join` **sans** `seq` (donc un instantané), jamais une réparation locale.
5. **Reconnexion proactive** : à `visibilitychange` (retour au premier plan), à `online`, et quand rien n'a été reçu depuis un délai au-delà du ping attendu (connexion morte sans fermeture).
6. **Intentions** : chaque action envoyée porte un `id` unique (UUID) ; elle reste « en attente » jusqu'à `ack` ou `error` ; un renvoi après reconnexion garde le même `id` (idempotence). **Pas de résultat optimiste** : l'interface peut montrer « envoyé », jamais « joué » avant l'événement du serveur. Une file d'intentions en attente est bornée.
7. **Aucune règle de jeu** dans le client : ni légalité, ni tour, ni score, ni tirage. L'interface peut désactiver un bouton d'après la vue reçue (« ton tour : oui / non », « actions possibles » publiées par le serveur) mais n'invente rien.
8. **Messages entrants** : enveloppe et version vérifiées, type inconnu **ignoré** (compatibilité ascendante), charge utile validée contre le schéma pour les types connus quand le coût est faible ; un message invalide est compté, pas affiché, jamais journalisé avec son contenu.
9. **Annonces du serveur** : `server.shutdown` met la machine en reconnexion douce, sans message d'erreur au joueur.
10. **Rien n'est journalisé du contenu** des messages (il peut contenir une main cachée) ; ni ticket ni pseudo dans les journaux ou les rapports d'erreur.
11. **État affiché pendant les coupures** : un bandeau discret « On te reconnecte… » après 2 secondes sans connexion ; il disparaît seul ; aucune action de jeu n'est proposée tant que la vue n'est pas rafraîchie. **Repli** (JF-006) : la lecture régulière REST de la salle reprend dès qu'on n'est plus en direct, et un instantané REST plus récent (son `seq` est plus grand) rattrape le direct ; elle s'arrête en direct.

## Conséquences

- Positives : la reprise est un cas nominal ; la triche côté client n'a aucun levier ; les transitions sont testables par un faux serveur.
- Négatives : une machine d'états et un faux serveur à maintenir ; aucune animation « prédictive ».
- Garde-fou : tests unitaires de la machine d'états (minuteries simulées), tests de composant avec faux serveur WebSocket, test de bout en bout de coupure réseau.

## Alternatives écartées

- Bibliothèque WebSocket « tout-en-un » avec reconnexion cachée → comportement de reprise non maîtrisé ; le protocole est le nôtre.
- Mise à jour optimiste avec correction a posteriori → incohérences visibles dans un jeu à information cachée.
