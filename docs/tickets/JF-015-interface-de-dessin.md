# JF-015 — Interface de dessin (zone, barre d'outils, 16 couleurs, épaisseurs, pot, annuler)

**Type** : fonctionnalité (composant + page de démonstration). **Attend** : JF-014 (moteur de dessin, fait). **Issue** : `kcharignon/jeux-front#18`. **Pour** : l'écran du dessinateur et celui du devineur de « Dessine des mots » (JF-016, JF-017), qui brancheront ce composant sur le temps réel.

## Contexte

Le moteur (JF-014) sait rejouer des actions ; il manque ce qui les produit avec un doigt ou une souris, et ce qui les montre. Le composant **ne parle pas au réseau** : il reçoit `actions` et émet `action` (voir [`docs/dessin.md`](../dessin.md) §12 pour ce que le serveur recevra). Le branchement WebSocket viendra avec JF-006 et JF-007.

## À faire (fait)

1. **`ZoneDessin.vue`** : un canevas de 320 × 240 (4/3, jamais déformé, centré dans la place donnée) et, pour le dessinateur, la barre d'outils. Mode **dessinateur** et mode **lecture seule** (`lecture`) : les devineurs voient le dessin se faire. Rendu synchrone et d'un seul appel (`putImageData`), aperçu local d'un geste sur une copie de la grille.
2. **Gestes** (`src/fonctionnalites/dessin/geste.ts`, logique pure) : crayon par morceaux (10 par seconde au plus, dernier morceau `fin: true`, plafond de 480 points par trait), formes élastiques, pot de peinture, geste interrompu ; événements pointeur (souris, doigt, stylet) avec `touch-action: none`, un seul doigt, points regroupés du navigateur (`getCoalescedEvents`).
3. **`BarreOutilsDessin.vue`** : crayon, carré, rond, triangle, pot de peinture, annuler ; quatre épaisseurs ; contour ou plein (pour les formes) ; seize couleurs (la première est la gomme). Chaque commande fait **au moins 44 px**, a un **nom accessible** (« Pot de peinture », « rouge », « Moyen »…) et dit son état par `aria-pressed` (la couleur choisie porte aussi une coche : jamais la couleur seule). Trois rangées, **sans défilement** sur 360 × 640.
4. **Thème** : le composant relit le thème (clair, sombre, forcé par `data-theme` ou celui du système) et repeint la feuille et les seize teintes sans perdre le dessin (`themeCourant.ts`).
5. **Page `/design/dessin`** (publique, comme le catalogue) : l'atelier, pour essayer les outils sans salle ni réseau ; « Je dessine » / « Je regarde » / « Tout effacer ». Sert aux essais de bout en bout et aux captures.
6. **Contrat** : tout ce que le composant envoie et que le back doit connaître est écrit dans [`docs/dessin.md`](../dessin.md) §12.

## Preuves

- Unitaires : gestes (`geste.test.ts` : cases, crayon par morceaux, formes, pot, interruption, plafond de points), aperçu, palette (coche lisible sur chaque teinte, deux thèmes), composant (`src/composants/dessin.test.ts` : rendu, rejeu, thème, cadence avec horloge simulée, points regroupés, un seul doigt, annulation, lecture seule, démontage), page (`AtelierDessinView.test.ts`).
- **Bout en bout** (`e2e/dessin-interface.spec.ts`) : on lit les **pixels** du canevas. Au **doigt** (événements tactiles réels de Chromium, projet `telephone`) et à la **souris** (projet `bureau`) : trait, rond plein, carré en contour puis pot de peinture rouge **dans** le carré (le rouge reste dedans), annuler jusqu'à la feuille vierge. Un toucher du crayon et du pot dans WebKit (iPhone, `@webkit`). Un doigt qui glisse ne fait pas défiler la page. Le bouton droit ne dessine pas. Lecture seule. Thème sombre, puis thème qui change en direct.
- **360 × 640** : pas de défilement, dessin d'au moins 320 px de large, toutes les commandes d'au moins 44 px et dans l'écran, **axe sans violation** en clair et en sombre (dessinateur et lecture).
- Captures **lues** (`make e2e-visual`, `captures/atelier-*.png`) : 360 × 640 et 1280 × 800, clair et sombre, dessinateur et lecture.
- `make quality` vert, seuils de couverture non baissés.

## Points d'attention pour le back

Voir [`docs/dessin.md`](../dessin.md) §12. Les deux qui comptent : le crayon envoie **au plus 10 morceaux par seconde** et un trait **ne dépasse pas 480 points** (il est fermé et un autre repart du même point) ; « annuler » n'est envoyé que s'il y a un dessin.

## Hors périmètre

Le branchement au temps réel (JF-006, JF-007), l'écran de manche (JF-016, JF-017 : mot à dessiner, chronomètre, liste des devineurs), la gomme à part (c'est le blanc, couleur 0), le zoom, l'enregistrement du dessin.
