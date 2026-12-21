# JF-017 — Essai complet de « Dessine des mots » contre le vrai back, et mode d'emploi

**Type** : vérification de bout en bout + documentation. **Attend** : JB-017 et JF-007, fusionnés. **Issue** : `kcharignon/jeux-front#20`. **Dernier ticket du premier jeu** : après lui, le propriétaire peut essayer.

## À faire (fait)

1. **Parcours à trois navigateurs contre le vrai back** (`make e2e-reel`, `e2e/reel.spec.ts`, « une partie de « Dessine des mots » à trois ») : création de la salle et arrivée de deux amis par le lien ; lancement ; choix du mot ; dessin en direct (un trait, un rond en contour, le pot de peinture rouge : les pixels apparaissent chez les deux devineurs) ; une mauvaise puis une bonne proposition ; un deuxième devineur qui trouve plus tard (le compte à rebours du serveur descend entre-temps) ; révélation avec les points, **identique pour les trois** ; **les trois dessins** (un par joueur) ; un dessin où un devineur ne trouve pas et où c'est **le vrai temps** (30 s) qui finit la manche ; le classement final, le même pour tous, **égal à la somme des gains de chaque révélation** ; « Rejouer » (hôte seul) et une nouvelle partie.
2. **Coupure et reprise d'un joueur** : au dessin 2, un devineur perd sa ligne (réseau tombé **et** WebSocket fermé), « On te reconnecte… » s'affiche, le dessin continue sans lui (une forme, un autre joueur qui trouve) ; au retour il retrouve tout seul le dessin fait en son absence et qui a déjà trouvé.
3. **Aucune fuite du mot** : les trames reçues par chaque navigateur sont lues (relais WebSocket transparent de Playwright, `routeWebSocket`). Pour chaque dessin, ni le mot ni les deux autres propositions ne figurent dans ce qu'a reçu un devineur **avant le dernier bon mot** ; un contrôle positif vérifie que le dessinateur, lui, les a bien reçus (le contrôle voit ce qu'il doit voir).
4. **Test instable corrigé** (`tests/monter-application.ts`) : « le back ne reconnaît plus le joueur » (route attendue `pseudo`, reçue `salle`) échouait environ une fois sur cent. **Cause** : la fin de session mène à `/pseudo`, un écran que le routeur charge à la demande (`import()`) ; ce chargement lit et transforme le fichier pour de vrai, hors des minuteries factices du test, et `flushPromises` ne lui laisse qu'un tour de boucle. Le test dépendait donc de la charge de la machine. **Correctif** : le montage de test précharge les écrans que l'application peut atteindre « toute seule » (`PseudoView`, `NonTrouveView`). Mesuré : 1 échec sur 96 passages sous processeur saturé avant, 0 sur 192 après.
5. **README** : « Tester le jeu en local », pour un non-technicien, une étape à la fois (back, temps réel, front, trois joueurs, salle, partie), ce qui doit s'afficher, un tableau de dépannage, et chaque terme défini en une phrase.
6. **Captures du parcours** (`make e2e-reel-captures`, dans `captures/essai-*`, lues) : choix, dessin (dessinateur, devineur avec « Pas ça », « a trouvé »), coupure (« On te reconnecte… »), révélation, fin (hôte, invité) en 360 × 640 clair et sombre, et 1280 × 800 pour le dessin et la fin.

## Ce que l'essai a appris

- **Aucun défaut de l'application n'est apparu** : le parcours est passé du premier coup côté front une fois les sélecteurs du test justes (cinq passages verts d'affilée ensuite, dont trois d'une traite).
- **`setOffline` de Playwright ne coupe pas un WebSocket déjà ouvert** (Chromium) : l'application ne voit alors aucune coupure. Pour une vraie coupure, le test passe le WebSocket par un relais (`page.routeWebSocket`) et le ferme lui-même, en plus de couper le réseau.
- **Deux fenêtres privées d'un même navigateur partagent leur mémoire** (Chrome, Edge, Firefox) : elles ne font qu'un joueur. Le README conseille `localhost` et `127.0.0.1` (deux « sites » pour le navigateur, donc deux identités, **vérifié** contre le vrai back avec le temps réel) plus une fenêtre privée.
- **Limite de débit du back** : 30 nouveaux joueurs par minute par adresse ; un passage de `make e2e-reel` en crée 15. Ne pas le lancer en boucle.
- Le serveur de développement de Vite écrit des `EPIPE` quand un WebSocket est fermé d'un coup (la coupure du test) : bruit de développement, sans effet.

## Hors périmètre

Un vrai téléphone et un vrai clavier ; la mise en ligne (JF-010) ; l'aide « Comment on joue ? » ; le deuxième jeu.
