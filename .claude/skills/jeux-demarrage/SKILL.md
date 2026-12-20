---
name: jeux-demarrage
description: Première session sur `jeux-front` (aucun code n'existe encore) : par où commencer, quoi lire, quoi valider avec le propriétaire, ordre de pose du squelette, rapport avec le back. À utiliser dès que le dépôt n'a pas de `src/` ou que la feuille de route n'a aucun ticket coché, pour reprendre la main après le terrain préparé, ou pour savoir « où en est-on, que faire ensuite ».
---

# jeux-demarrage — reprendre le front depuis zéro

Le dépôt a été **préparé sans code** (2026-12-19) : décisions proposées, feuille de route, principes produit, skills. Ton premier travail n'est pas d'écrire des écrans : c'est de **faire valider le cap**, de poser un socle qui rend les tickets suivants sûrs, puis de **suivre le back par le contrat**.

## 0. Lire, dans cet ordre (≈ 20 minutes)

1. `CLAUDE.md`, puis `docs/adr/README.md` et les ADR 0001 à 0008.
2. `docs/roadmap.md`, `docs/principes-produit.md` (parcours, voix, glossaire, erreurs : **la référence produit**).
3. Les skills : `/jeux-front-dev`, `/jeux-front-temps-reel`, `/jeux-po`.
4. Le dépôt frère **en lecture seule** : `../jeux-back/CLAUDE.md`, `../jeux-back/docs/roadmap.md`, `../jeux-back/docs/realtime/protocole.md` (brouillon du contrat WebSocket), `../jeux-back/docs/questions-ouvertes.md`. Tu ne modifies pas le back depuis ici : tu dis dans ta PR ce qu'il faut y changer.

Tu **ne connais pas** l'autre projet hébergé sur le même serveur et tu n'y touches pas.

## 1. Ce qui est décidé par le propriétaire (ne se rouvre pas)

Front Vue, back PHP, WebSocket, deux dépôts, `soiree-jeux.kantin.eu`, pas de nouveau nom de domaine, même hébergeur que son autre projet. Produit : jeux de société en ligne, en temps réel, entre proches non techniques, sur téléphone d'abord.

## 2. Ordre de travail

1. **JF-000 (cadrage)** : en séance avec le propriétaire, **en même temps que JB-001** du back (les deux dépôts partagent les décisions : invités ou comptes, jeux, hébergement). Valider les ADR du front un par un ; pas de code avant.
2. **JF-001 (squelette)** : indépendant du back. C'est le moment de poser les garde-fous (types stricts, lint, format, couverture en cliquet, échec sur `console.warn`, Playwright) et de **prouver** qu'ils échouent quand on les viole.
3. **JF-002 (contrat figé)** dès que le back a publié son premier contrat ; ensuite, un ticket `JF` n'avance que quand le ticket `JB` dont il dépend est fusionné.
4. Les écrans arrivent dans l'ordre de la feuille de route : design, identité du joueur (pseudo et uuid), salle, client temps réel, premier plateau, reprise, installable, livraison.

Un ticket = une branche = une PR ; on coche la feuille de route dans la même PR.

## 3. Comment parler au propriétaire

- Il **n'est pas devops** et le français est sa langue : une étape par message, le but en une phrase, ce qu'il doit voir si ça marche, puis tu attends son résultat. Chaque terme technique nouveau est défini.
- **Jamais de secret** dans le chat. Tu ne te connectes à aucun serveur.
- Une décision de produit a un défaut raisonnable : applique-le, note-le, ne demande que ce qui est bloquant. Les décisions bloquantes sont dans `../jeux-back/docs/questions-ouvertes.md` ; tu les poses **une fois** pour les deux dépôts.
- Pour toute décision visible par ses proches (textes, couleurs, nom), montre une **capture** plutôt qu'une description.

## 4. Pièges

- Coder avant JF-000 : les ADR sont des propositions.
- Deviner un message WebSocket ou une route du back : le contrat d'abord (`../jeux-back/docs/realtime/`), figé dans `api/` par `make api-update ref=<sha>`.
- Installer Node sur l'hôte : tout tourne dans Docker (`make`).
- Mettre une règle de jeu (légalité, tour, score) dans un composant : le serveur fait autorité.
- Écrire un texte en dur dans un composant, un « vous », un jargon : `docs/principes-produit.md` et le test de voix.
- Se fier à `jsdom` pour la mise en page, le contraste ou la reconnexion : ce sont des tests de bout en bout (peu, ciblés).
- Fusionner sans l'accord explicite du propriétaire pour ce dépôt (tant que la question est ouverte), ou avec une CI qui n'est pas entièrement verte.

## 5. Définition de « le terrain est posé »

`make install && make check` passent en local et en CI, une page vide s'affiche et est testée (composant + bout en bout de fumée), le contrat du back est figé et ses types sont générés, la voix du produit est testée. Là, passe aux écrans.
