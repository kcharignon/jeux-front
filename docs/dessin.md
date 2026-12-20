# Dessin : rastérisation déterministe

Le serveur ne dessine jamais : il valide, ordonne et relaie des **actions** (« Dessine des mots », ADR 0012 du back). Chaque client rejoue la même liste d'actions et doit obtenir **la même grille, case pour case** : c'est ce qui rend le pot de peinture identique partout. Ce document est la règle ; le code de référence est `src/fonctionnalites/dessin/` (TypeScript pur, sans DOM) ; les **vecteurs d'essai** de [`dessin-vecteurs.json`](dessin-vecteurs.json) permettent à n'importe quelle réécriture (le back en PHP, un autre client) de vérifier qu'elle donne les mêmes empreintes.

**Tout est entier.** Aucun flottant, aucun anticrénelage, aucune dépendance au navigateur ni à l'écran. Une case vaut un indice de couleur.

## 1. La grille

- **320 colonnes × 240 lignes**. Case `(x, y)` : `x` de 0 à 319 (de gauche à droite), `y` de 0 à 239 (de haut en bas).
- Une case contient un **indice de couleur de 0 à 15**. Feuille vierge : tout à `0`.
- Octets de la grille (pour l'empreinte) : un octet par case, **ligne par ligne, de haut en bas** (`octet[y × 320 + x]`), soit 76 800 octets.
- Tout ce qui sort de la grille est **ignoré** (rogné), case par case.

### Palette (indice : nom)

0 blanc (fond ; sert de gomme), 1 noir, 2 gris clair, 3 gris foncé, 4 rouge, 5 orange, 6 jaune, 7 vert clair, 8 vert foncé, 9 turquoise, 10 bleu clair, 11 bleu foncé, 12 violet, 13 rose, 14 marron, 15 beige.

Les **noms et les indices** viennent du jeu ; les **teintes** sont au front (`palette.ts`, deux jeux : clair et sombre ; la feuille reste claire dans les deux thèmes, c'est du papier). Le rendu n'influence jamais la grille.

## 2. Les actions

Le moteur rejoue une liste d'actions depuis une feuille vierge. Champs (ceux du protocole) :

| `op` | Champs | Effet |
|---|---|---|
| `trait` | `id`, `couleur`, `epaisseur`, `points` (`[[x, y], …]`), `fin` | un trait, envoyé par morceaux |
| `forme` | `forme` (`carre`, `rond`, `triangle`), `x0`, `y0`, `x1`, `y1`, `couleur`, `epaisseur`, `plein` | une forme |
| `remplir` | `x`, `y`, `couleur` | le pot de peinture |
| `annuler` | — | retire le dernier dessin |

**Action légale** (sinon elle est **ignorée**, rien ne change : le serveur la refuse avec `ACTION_ILLEGALE`, le moteur ne la rejoue pas) :

- coordonnées **entières** dans la grille (`x` de 0 à 319, `y` de 0 à 239) ; `couleur` entier de 0 à 15 ; `epaisseur` entier de 0 à 3 ;
- `forme` est l'un des trois noms ; `plein` et `fin` sont des **booléens** ; `id` est un nombre ou une chaîne non vide ;
- `points` : de 1 à 500 points par morceau (le serveur plafonne aussi le trait entier à 500 points et la manche à 400 actions : ces plafonds-là sont au serveur) ;
- toute autre valeur de `op`, ou un champ manquant, rend l'action illégale.

Un **dessin** est l'unité d'annulation : un trait entier (tous ses morceaux), une forme, un remplissage.

## 3. Le pinceau

Quatre épaisseurs, indices 0 à 3 : **2, 4, 8 et 16 cases** de diamètre `d`. Le pinceau est un **disque de diamètre `d`** :

- le pinceau posé sur la case `(x, y)` occupe la fenêtre de `d × d` cases dont le coin haut gauche est `(x − ⌊d/2⌋, y − ⌊d/2⌋)` (pour un diamètre pair, la case visée est donc celle du bas et de la droite du centre) ;
- dans cette fenêtre, la case `(i, j)` (`i` colonne, `j` ligne, de 0 à `d − 1`) est colorée si `(2i + 1 − d)² + (2j + 1 − d)² ≤ d²` ;
- le `2·` et le `+ 1` mettent le centre au milieu de la fenêtre sans fraction : tout est entier.

Exemples : `d = 2` donne un carré de 2 × 2 ; `d = 4` donne un carré de 4 × 4 sans ses quatre coins ; `d = 5` (utilisé par `rond`) donne `.###. ##### ##### ##### .###.`.

Pour une ligne `j`, les colonnes colorées forment un intervalle `[(d − r) >> 1, (d − 1 + r) >> 1]` avec `r = ⌊√(d² − (2j + 1 − d)²)⌋`, la racine carrée **entière** (le plus grand `r` tel que `r² ≤ valeur`, sans passer par un flottant). `>>` est le décalage arithmétique (division par 2 arrondie vers le bas).

## 4. Le trait

Un trait est une suite de points `p₀, p₁, … pₙ`.

- **Un seul point** : le pinceau posé sur ce point.
- **Plusieurs points** : pour chaque paire `(pₖ₋₁, pₖ)`, le **segment de Bresenham** ci-dessous, avec le pinceau posé sur **chaque case du segment** ; le résultat est l'**union** de tous ces pinceaux (tout est de la même couleur : l'ordre ne compte pas).

Segment de `(x0, y0)` à `(x1, y1)`, les deux bouts inclus :

```
dx = |x1 − x0|            dy = −|y1 − y0|
sx = (x0 < x1) ? 1 : −1   sy = (y0 < y1) ? 1 : −1
erreur = dx + dy ; x = x0 ; y = y0
répéter :
    poser le pinceau en (x, y)
    si x = x1 et y = y1 : fin
    e2 = 2 × erreur
    si e2 ≥ dy : erreur += dy ; x += sx
    si e2 ≤ dx : erreur += dx ; y += sy
```

L'**ordre des deux bouts compte** (en cas d'égalité d'erreur, le tracé n'est pas symétrique) : on va toujours du point `k − 1` au point `k`.

### Un trait envoyé par morceaux

Un geste est envoyé en plusieurs actions `trait` de même `id` ; la dernière porte `fin: true`. Le moteur les assemble :

- un morceau **prolonge** le trait précédent si **le dernier dessin est un trait encore ouvert** (pas de `fin`) **de même `id`** : ses points sont ajoutés à la suite, et le segment qui relie le dernier ancien point au premier nouveau point est tracé aussi ;
- sinon (autre `id`, trait déjà terminé par `fin`, autre dessin entre-temps, annulation), le morceau **ouvre un nouveau trait** ;
- `couleur` et `epaisseur` sont ceux du **premier** morceau ; ceux des suivants sont ignorés ;
- le trait entier compte pour **un** dessin à annuler ; l'annulation d'un trait ouvert le retire en entier et **ferme** le trait précédent s'il était ouvert.

Peindre un trait morceau par morceau donne la même grille que de le peindre d'un seul tenant.

## 5. Les formes

Un glissement va de `(x0, y0)` à `(x1, y1)`.

- `c = max(|x1 − x0|, |y1 − y0|)` ; `n = c + 1` (le côté en cases, **bouts inclus**) ;
- `sx = −1` si `x1 < x0`, sinon `+1` ; `sy = −1` si `y1 < y0`, sinon `+1` (un déplacement nul sur un axe compte comme positif) ;
- la **case englobante** part de `(x0, y0)` dans le sens du glissement : ses cases sont `(x0 + sx·i, y0 + sy·j)` pour `i` et `j` de 0 à `c`. Elle peut sortir de la grille (le côté suit le plus grand des deux déplacements) : ce qui sort est rogné ;
- on raisonne dans le repère local `(i, j)` : `(0, 0)` est la case `(x0, y0)`.

`t` est le diamètre du pinceau (2, 4, 8 ou 16). Pour un **contour**, c'est une bande de `t` cases **à l'intérieur** de la case englobante (la forme ne dépasse jamais du glissement). Si la bande est trop épaisse pour la forme, elle est **pleine**.

### Carré

- Plein : toute la case englobante.
- Contour : les cases où `i < t` ou `j < t` ou `i ≥ n − t` ou `j ≥ n − t`.

### Rond

- Plein : le **disque inscrit**, même formule que le pinceau avec `d = n` : `(2i + 1 − n)² + (2j + 1 − n)² ≤ n²`.
- Contour : les cases du disque inscrit **moins** celles du disque de diamètre `n − 2t` ayant le même centre : `(2i + 1 − n)² + (2j + 1 − n)² ≤ (n − 2t)²` (rien à retirer si `n − 2t ≤ 0`).

### Triangle rectangle isocèle

L'**angle droit est en `(x0, y0)`**, les jambes de longueur `c` le long des deux côtés de la case englobante ; le sens du glissement choisit l'une des quatre orientations (l'angle droit est toujours à la case de départ, l'hypoténuse du côté opposé).

- Plein : les cases où `i + j ≤ c`.
- Contour : les cases du triangle plein où **`i < t`** ou **`j < t`** ou **`c − (i + j) < th`**, avec `th = t + ⌊t / 2⌋` (la bande de l'hypoténuse est plus large pour paraître aussi épaisse que les jambes : `t × √2` arrondi, en entiers).

## 6. Le pot de peinture

`remplir(x, y, couleur)` : soit `cible` la couleur actuelle de la case `(x, y)`.

- Si `cible = couleur` : **rien ne change**.
- Sinon, toutes les cases de **couleur exactement `cible`** reliées à `(x, y)` par une suite de cases **voisines par un côté** (haut, bas, gauche, droite : **4 voisins**, jamais en diagonale) prennent `couleur`.

La zone est unique : n'importe quel algorithme (par lignes, par pile, récursif) donne le même résultat. Le remplissage agit sur la grille **telle qu'elle est à ce moment** de la liste : l'ordre des actions compte.

## 7. Annuler

`annuler` retire le **dernier dessin** (trait entier, forme ou remplissage) ; la grille redevient celle du rejeu de tous les dessins restants, **dans l'ordre**, depuis une feuille vierge (un remplissage dépend de ce qui le précède : on ne « défait » pas, on rejoue). `annuler` sans dessin est légale et sans effet.

L'implémentation de référence garde une copie de la grille toutes les 16 opérations pour ne rejouer que les dernières ; c'est une optimisation sans effet sur le résultat (testée).

## 8. L'empreinte

L'empreinte d'une grille est le **SHA-256 de ses 76 800 octets**, en hexadécimal minuscule (64 caractères). Le moteur contient son propre SHA-256 en TypeScript pur (`empreinte.ts`) : le même code donne la même empreinte dans tous les navigateurs, sans `crypto.subtle` (réservé aux pages sécurisées).

## 9. Les vecteurs d'essai

[`dessin-vecteurs.json`](dessin-vecteurs.json) : `{ version, description, grille, vecteurs: [{ nom, description, empreinte, casesColorees, actions }] }`.

Pour chaque vecteur : rejouer `actions` depuis une feuille vierge, calculer l'empreinte de la grille et la comparer à `empreinte` (et compter les cases différentes du fond pour `casesColorees`, qui aide à diagnostiquer un écart). Ils couvrent chaque outil, les quatre épaisseurs, les quatre sens de glissement, les bords et le rognage, le trait par morceaux, les remplissages (zone fermée, serpentin, diagonales), l'annulation jusqu'au vide, les actions illégales ignorées, un dessin « maison » et un dessin de 400 actions tirées au hasard (graine fixe).

Le fichier est **généré** : après un changement **voulu** de ces règles, `make dessin-vecteurs` le réécrit (les tests du front échouent tant que le fichier ne correspond pas à ses définitions ni au moteur). Le back et les autres clients **ne le modifient pas** : s'ils trouvent une autre empreinte, c'est leur rastérisation qui s'écarte de ce document.

## 10. Vitesse

Mesures (Docker, `make e2e`, plus gros vecteur : 555 actions dont des traits par morceaux, des formes, des remplissages et des annulations) : environ **11 ms** dans Chromium, **8 ms** dans WebKit, **18 ms** dans Firefox (critère du ticket : 400 actions en moins de 100 ms). Le trait est la partie coûteuse : pour chaque ligne de la grille touchée par un segment, le moteur ne garde que la colonne la plus à gauche et la plus à droite touchées par les pinceaux (ils se recouvrent de proche en proche : leur union est un seul intervalle), puis colore chaque ligne d'un coup. C'est exactement l'union de la définition du §4 (un test compare les deux sur des milliers de segments).

## 11. Rendu

`grilleEnPixels(grille, theme)` donne des pixels RGBA opaques (1 case = 1 pixel, 320 × 240) et `grilleEnImageData(grille, theme)` un `ImageData` à poser sur un canevas de 320 × 240 (`putImageData`), puis à agrandir en CSS (`image-rendering: pixelated`). Le rendu ne change jamais la grille.

## 12. L'interface : les gestes et ce que le composant envoie

La zone de dessin (`src/composants/ZoneDessin.vue`, ticket JF-015) **ne parle pas au réseau**. Elle reçoit la liste `actions` du dessin et **émet** (`action`) celles que fait le dessinateur ; la manche les envoie au serveur **et** les ajoute tout de suite à `actions` (écho local : le trait suit le doigt sans attendre le réseau). `lecture` : les devineurs voient le dessin se faire, sans barre d'outils. `actions` ne fait que grandir ; pour recommencer une feuille, on change la `key` du composant. Ce qui suit est ce que **le serveur recevra** : les points sur lesquels le back doit s'aligner.

- **Le crayon** envoie ses points **par morceaux**, **un toutes les 100 ms au plus** (10 messages par seconde : sous le plafond de 12, et 300 actions au plus pour 30 s de trait continu, sous les 400 d'une manche). Chaque morceau ne contient que les points **neufs** (jamais le dernier point du morceau précédent : le moteur relie de lui-même). Le dernier morceau, envoyé au moment où le doigt se lève, porte `fin: true` ; il n'est jamais vide (si rien n'est neuf, il répète le dernier point). Un simple toucher est donc **un trait d'un seul point** (`fin: true`) : un point rond.
- **Un trait ne dépasse jamais 480 points** (plafond du serveur : 500). À 480 points le composant le ferme (`fin: true`, **tout de suite**, sans attendre le battement) et ouvre un autre trait, d'un autre `id`, **qui repart du même point**. Conséquence assumée : « Annuler » défait le dernier de ces morceaux, pas tout un gribouillis.
- **`id` d'un trait** : un entier. Le premier trait d'une feuille a l'`id` `actions.length + 1` (la liste que le composant reçoit au montage), puis chaque trait en prend un de plus. Les `id` ne se suivent pas forcément (une forme ou un remplissage n'en consomment pas) mais ne se répètent jamais, même après une reprise de connexion (chaque trait envoie au moins une action).
- **Les formes** (`carre`, `rond`, `triangle`) s'étirent sous le doigt (aperçu local, rien n'est envoyé) et **une seule action `forme`** part au relâchement, avec le point d'arrivée au moment où le doigt se lève. Un toucher sans glisser (arrivée = départ) **n'envoie rien**.
- **Le pot de peinture** envoie **un `remplir`** au relâchement, à la **case où le doigt se lève** (pas celle où il s'est posé), pour que le joueur puisse viser en glissant.
- **Annuler** n'envoie `{op:'annuler'}` que s'il y a quelque chose à annuler (le bouton est grisé sinon) : jamais d'`annuler` à vide.
- **Un geste interrompu** (`pointercancel`, doigt qui quitte la fenêtre, passage en lecture) : un trait déjà commencé est **fermé** (`fin: true` sur ses derniers points) ; une forme ou un remplissage en cours est **abandonné** sans rien envoyer.
- **Cases** : la position du doigt est ramenée à la case de la grille (`versCase`), **rognée** à la grille : jamais de coordonnée hors de 0..319 × 0..239 (le serveur les refuse). Un doigt qui sort de la zone en dessinant continue sur le bord.
- **Un seul doigt** dessine à la fois (les autres sont ignorés) ; seul le bouton principal de la souris dessine.
- **Rendu** : un seul appel de `putImageData` par changement, sur un canevas de 320 × 240 agrandi en CSS (`image-rendering: pixelated`). Pendant un geste, l'aperçu (trait pas encore envoyé, forme en train d'être tirée) est peint sur **une copie** de la grille : ce qui n'est pas confirmé n'entre jamais dans le dessin.
