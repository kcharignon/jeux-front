# JF-014 — Moteur de dessin déterministe (grille, crayon, formes, pot de peinture, annuler)

**Type** : fonctionnalité (logique pure, aucun écran). **Attend** : rien (indépendant du back ; issue `kcharignon/jeux-front#17`). **Pour** : le premier jeu « Dessine des mots » (règles : `docs/jeux/dessine-des-mots.md` du back, section « Le dessin » ; ADR 0012 du back). Les écrans du dessinateur et du devineur viendront après.

## Contexte

Le serveur ne dessine jamais : il valide, ordonne et relaie des **actions**. Chaque client les rejoue ; pour que le pot de peinture donne le même résultat partout, la rastérisation est **entière, sans anticrénelage**, écrite une fois ici et décrite dans [`docs/dessin.md`](../dessin.md) pour que le back (ou un autre client) la refasse à l'identique. Des **vecteurs d'essai** partagés ([`docs/dessin-vecteurs.json`](../dessin-vecteurs.json)) fixent le résultat attendu (empreinte SHA-256 de la grille).

## À faire (fait)

1. **Module pur** `src/fonctionnalites/dessin/` (TypeScript, sans DOM ni dépendance) : `Dessin` (applique les actions une à une, garde `grille` à jour, `annulables`) et `rejouer(actions)`. Grille de 320 × 240 octets (indice de palette 0 à 15, fond 0).
2. **Outils** : `trait` (par morceaux, un seul point = tampon, 4 épaisseurs 2 / 4 / 8 / 16 cases, pinceau rond), `forme` (carré, rond, triangle rectangle isocèle ; contour ou plein ; les quatre sens), `remplir` (4 voisins, couleur exacte), `annuler` (le dernier dessin ; jusqu'au vide).
3. **Actions illégales ignorées** (`actionValide`) : hors grille, non entières, champ manquant, autre `op` : rien ne change, comme le serveur les refuse.
4. **Empreinte** (`empreinte.ts`) : SHA-256 en TypeScript pur (même code dans tous les navigateurs, sans `crypto.subtle`), vérifié contre `node:crypto`.
5. **Rendu** (`palette.ts`) : `grilleEnPixels` (RGBA) et `grilleEnImageData`, deux jeux de 16 teintes (clair, sombre). Contraste avec la feuille et écart entre couleurs vérifiés par les tests.
6. **Vecteurs d'essai** : 25 listes d'actions et leur empreinte, générés par `make dessin-vecteurs` (le test échoue si le fichier et le moteur divergent).
7. **Trois moteurs de navigateur** : Firefox ajouté à l'image des essais de bout en bout, à la CI et à `make e2e` (projet `firefox`, tests `@moteur`).

## Palette retenue

| Indice | Nom | Clair | Sombre |
|---|---|---|---|
| 0 | blanc (fond, gomme) | `#FFFFFF` | `#F3EFE6` |
| 1 | noir | `#1E1E24` | `#1E1E24` |
| 2 | gris clair | `#C4C8CE` | `#B4B8BE` |
| 3 | gris foncé | `#5F646C` | `#5F646C` |
| 4 | rouge | `#E23B3B` | `#E23B3B` |
| 5 | orange | `#F28A1E` | `#F28A1E` |
| 6 | jaune | `#F7D117` | `#F5CC12` |
| 7 | vert clair | `#8CD23C` | `#86CC36` |
| 8 | vert foncé | `#1F7A3A` | `#1F7A3A` |
| 9 | turquoise | `#17B3B0` | `#17A8A5` |
| 10 | bleu clair | `#5CB7F2` | `#58B2EC` |
| 11 | bleu foncé | `#2447B8` | `#2447B8` |
| 12 | violet | `#8A4FD0` | `#8A4FD0` |
| 13 | rose | `#F27AB3` | `#F274AE` |
| 14 | marron | `#8A5428` | `#8A5428` |
| 15 | beige | `#E8CFA0` | `#DCC18E` |

La feuille reste **claire dans les deux thèmes** (c'est du papier) : le thème sombre l'adoucit et fonce un peu le gris clair et le beige pour qu'ils s'en détachent encore. Les noms et les indices viennent du jeu ; les teintes sont au front.

## Preuves

- Unitaires (`src/fonctionnalites/dessin/*.test.ts`) : pinceau (quatre épaisseurs, quatre coins, hors grille), **équivalence** du tracé de segment avec la pose du pinceau sur chaque case (1 400 segments au hasard, bords compris), formes (dessins attendus écrits à la main : quatre orientations du triangle, contour, hors grille, glissement nul, toute la grille), remplissage (feuille entière, zone fermée, diagonale, serpentin, couleur exacte, même couleur), trait par morceaux (même grille quel que soit le découpage), annuler (jusqu'au vide, remplissage, copies de reprise, loin dans l'historique), SHA-256 contre `node:crypto` (toutes les longueurs autour des blocs de 64 octets), palette.
- **400 actions en moins de 100 ms** : vérifié sans couverture, dans les trois moteurs, par `e2e/dessin.spec.ts` : environ 11 ms (Chromium), 8 ms (WebKit), 18 ms (Firefox) pour 555 actions. Le test unitaire n'est qu'un garde-fou large (moins de 500 ms avec la couverture, qui multiplie la durée par 3 à 5 : un seuil de 100 ms y serait capricieux).
- **Mêmes empreintes dans Chromium, WebKit et Firefox** pour les 25 vecteurs (`e2e/dessin.spec.ts`), et un vrai `ImageData` posé sur un canevas puis relu pixel pour pixel.
- `make quality` vert, seuils de couverture non baissés.

## Points d'attention pour le back

- Noms de formes du moteur : `carre`, `rond`, `triangle` ; `id` d'un trait : nombre ou chaîne non vide ; `fin` et `plein` : booléens obligatoires. À aligner avec le protocole du back si besoin.
- Un trait plus long que 500 points par morceau est ignoré (le plafond de 500 points par trait et de 400 actions par manche reste au serveur).
- `annuler` ferme le trait en cours ; un morceau de plus ouvre un autre trait (`docs/dessin.md` §4).

## Hors périmètre

Les écrans (canevas, palette, outils, bouton Annuler), l'envoi des actions au serveur (JF-006 et suivants), la gomme (c'est le fond, couleur 0), le zoom.
