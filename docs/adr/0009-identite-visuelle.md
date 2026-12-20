# 0009 — Identité visuelle : une soirée entre amis autour d'une table

- **Statut** : Proposed (posée le 2026-12-20 pour livrer le premier parcours ; le propriétaire peut tout changer en modifiant `theme.css` et les pièces)
- **Date** : 2026-12-20
- **Liens** : [0001](0001-stack-du-front.md), [0005](0005-design-accessibilite-mobile.md), `src/design/theme.css`, `src/illustrations/`, `docs/maquettes/ecrans.html`

## Contexte

Les joueurs sont des proches sur téléphone, souvent le soir. L'ADR 0005 fixe les règles d'accessibilité et de jetons ; il manquait une **identité** : ce que l'on voit, avec quelle palette, et ce qu'on a le droit de dessiner. L'interface doit donner du plaisir sans jamais gêner la lecture ni le geste.

## Décision

1. **Thème** : une soirée entre amis autour d'une table, à la lumière d'une lampe (dés, pions, cartes). Chaleureux, rond, lisible. **Pas de saisons**, pas de décor qui change.
2. **Palette posée avant de dessiner** (`src/design/theme.css`, seul endroit où s'écrit une couleur). Clair : papier crème, encre indigo, bouton indigo. Sombre : nuit indigo, texte crème, bouton ambre (la lampe). Le thème suit le système ; `data-theme="clair|sombre"` le force (planche de contact, tests).
3. **Contrastes AA vérifiés par test** (`contraste.test.ts`) dans les deux thèmes : texte 4,5:1, bordures de champ, focus et bouton 3:1, **texte lisible par-dessus la scène de fond** (l'opacité `--scene-opacite` est réglée par ce test).
4. **Illustrations** (`src/illustrations/`, composants Vue ne contenant qu'un `<svg>`), aplats plats et ronds : un ton plus sombre en bas à droite, une tache de lumière, grands yeux et joues roses pour le personnage (un dé qui sourit), ombre de contact en ellipse à 16 %. Chaque pièce porte son propre halo : elle ne dépend pas du fond. Jamais de texte, de dégradé, de contour (sauf un trait fin en `currentColor`), d'`id`, de `<style>`, d'`<image>`, de `<title>` ; `aria-hidden="true"` et `focusable="false"` ; couleurs par `var(--illu-*)` (palette fixe, mêmes valeurs clair et sombre), 6 familles de couleur au plus par pièce. Grilles : personnage `0 0 280 220` (< 4 Ko), icône `0 0 120 120` (< 2 Ko), scène de fond `0 0 400 240` (< 6 Ko). Rien n'est animé. **Tout cela est vérifié par `illustrations.test.ts`.**
5. **Où dessiner** : un **héros** à l'accueil et à l'écran du pseudo ; **« salle en attente »** quand le joueur est seul ; **erreur** et **introuvable** sous un message ; la **scène de fond** (décor discret) seulement sur l'écran d'une salle à plusieurs ; des **pions** de couleur dans la liste des joueurs. **Jamais deux grandes pièces sur le même écran, jamais d'illustration dans un champ, un bouton, un dialogue ni une erreur de saisie** (le message d'erreur d'un formulaire reste du texte). À 360 × 640, le bouton principal reste visible sans défiler.
6. **Composants** `Ui*` (`UiBouton`, `UiChamp`, `UiMessage`, `UiDialogue`, `UiEtiquette`, `UiIllustration`) : cible tactile de 48 px, champs à 16 px, jetons seuls (jamais d'hexadécimal dans un composant). Catalogue public sur `/design`, avec la planche de contact des pièces sur fond clair **et** sombre.
7. **Preuves à lire** : maquette HTML (`docs/maquettes/ecrans.html`, générée par `scripts/maquette.mjs`), planche de contact et captures réelles (`make e2e-visual`, 360 × 640, 390 × 844, 1280 × 800, clair et sombre, dans `captures/`), axe dans les deux thèmes (`make e2e`).
8. **Pas de police externe** (CSP) : pile système arrondie. L'image de captures embarque une police avec gras, sinon les captures mentent.

## Conséquences

- Positives : une identité reconnaissable, changeable en un fichier ; la lisibilité et l'accessibilité sont des tests, pas des intentions.
- Négatives : chaque nouvelle pièce passe des tests stricts ; la palette des illustrations est fixe (pas de variante selon le thème).
- Non fait (à la demande) : ornement de coin, choix manuel du thème (aujourd'hui : celui du système).
- Garde-fou : `contraste.test.ts`, `illustrations.test.ts`, `e2e/design.spec.ts` (axe), captures lues.

## Alternatives écartées

- Saisons ou thèmes de fête → hors besoin du produit, et chaque thème double le travail de contraste.
- Illustrations en images (PNG, WebP) → poids, pas de thème, pas de test de contraste.
- Police de caractères externe → CSP, vie privée, aucun gain pour un texte court.
