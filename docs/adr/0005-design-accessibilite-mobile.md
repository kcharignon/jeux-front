# 0005 — Design par jetons, accessibilité, mobile d'abord, plateaux de jeu

- **Statut** : Proposed
- **Date** : 2026-12-19
- **Liens** : `docs/principes-produit.md`, skill `/jeux-po`

## Contexte

Public : des proches sur téléphone, souvent un soir, parfois dans une pièce sombre, parfois en vocal en même temps. Un jeu de société se joue à plusieurs en regardant un plateau et en parlant : l'écran doit s'effacer devant la partie.

## Décision

1. **Mobile d'abord** : tout se conçoit à 360 px de large ; le bureau est une extension (plateau plus grand, colonnes), jamais l'inverse. Un bouton principal visible sans défiler. Mode portrait par défaut ; un plateau qui exige le paysage le dit et fonctionne aussi en portrait si c'est possible.
2. **Jetons de design** (`src/design/theme.css`), thèmes **clair et sombre** (suit le système, choix mémorisé) ; classes Tailwind de jeton (`bg-surface`, `text-muted`…) ; jamais d'hexadécimal dans un composant. Composants `Ui*` du projet, catalogue sur `/design`.
3. **Accessibilité WCAG AA** : contrastes vérifiés (axe, deux thèmes), cibles tactiles ≥ 44 px, clavier complet, focus visible, `aria-live` poli pour les annonces de jeu (« C'est à Léa de jouer »), `prefers-reduced-motion` respecté. **Jamais la couleur seule** pour porter une information de jeu : ajouter forme, motif, étiquette ou icône.
4. **Toucher d'abord** : tout geste a une alternative au toucher simple ; **jamais de glisser-déposer obligatoire** (choisir puis toucher la destination suffit) ; aucune action destructrice au survol ou au double-clic ; confirmations seulement pour ce qui ne se défait pas.
5. **Plateaux** : un composant par jeu (`src/fonctionnalites/jeux/{nom}/`) qui reçoit la **vue** du joueur et émet des intentions ; en SVG ou en HTML/CSS (pas de moteur de jeu par défaut) ; dimensionné par conteneur ; toute image est locale (aucune ressource externe).
6. **Retours** : son et vibration **désactivés par défaut**, activables dans un réglage ; animation courte, désactivable ; aucune animation ne retarde l'information (le serveur est déjà passé à la suite).
7. **Écran allumé** : l'API de verrou d'écran peut être demandée pendant une partie, avec repli silencieux si elle est absente.
8. **Textes** dans `fr.ts` seulement, tutoiement, phrases de 15 mots au plus (`docs/principes-produit.md`) ; tout nom de joueur est du texte, jamais du HTML.
9. **Installable** (manifeste, icônes) : le service worker ne met en cache que les fichiers statiques (ni `/api`, ni `/ws`), et une mise à jour **ne recharge jamais la page pendant une partie** : elle s'applique au prochain lancement.

## Conséquences

- Positives : un produit utilisable par des non-techniciens ; peu de dépendances.
- Négatives : la contrainte « toucher d'abord » complique certains plateaux ; chaque jeu demande un vrai travail de composant.
- Garde-fou : axe dans les deux thèmes, captures lues, test de voix (un « vous » ou un point d'exclamation fait échouer), test à 360 px.

## Alternatives écartées

- Un moteur de rendu de jeu pour tous les plateaux → poids et complexité hors de proportion.
- Design bureau d'abord → contraire au public.
