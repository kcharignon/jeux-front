# JF-013 — Copier le code de la salle (icône « deux rectangles »)

**Type** : fonctionnalité, petite. **Attend** : rien du back (aucune route, aucun changement de contrat). **Décision du propriétaire du 2026-12-20** : pouvoir copier le **code** de la salle, pas seulement le lien, avec l'icône classique de copie (deux rectangles superposés). Elle répond à la question ouverte « afficher le code en grand avec un bouton copier ».

## Contexte

Le code (6 caractères, alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, sans `0`, `O`, `1`, `I`, `L`) était déjà affiché en grand. On pouvait copier le **lien** (« Inviter », « Copier le lien »), pas le code : or on se dicte souvent un code, ou on le colle dans « Rejoindre » à l'accueil. Le code n'est pas un secret (ni le lien) ; l'uuid du joueur, lui, n'apparaît nulle part dans ce geste.

## Parcours (gestes)

| Parcours | Gestes | Appels |
|---|---|---|
| Copier le code | **1** : toucher le bouton rond à côté du code | aucun |
| Copier le code, presse-papiers refusé | 2 : toucher, puis toucher le champ (le texte se sélectionne) | aucun |

« Inviter » reste le **seul bouton principal** de l'écran ; « Copier le lien » reste en secondaire ; le bouton icône est un secondaire rond, à côté du code.

## À faire (fait)

1. **Bouton** `BoutonCopierCode.vue` : rond (48 px, au-dessus des 44 px demandés), bordé comme un bouton secondaire, icône SVG inline plate (deux rectangles superposés, `aria-hidden`, `focusable="false"`), nom accessible **« Copier le code »** (texte masqué). Il passe brièvement en **coche** après la copie ; son **nom ne change pas** (la phrase est annoncée à part).
2. **Code en grand + bouton** (`CodeSalle.vue`) : le code reste dans le titre `h1` (lu lettre par lettre, « Salle K 7 M 2 Q X ») ; le bouton est **hors du titre**, dans un emplacement (slot) à droite du code, aligné sur sa ligne. Rien ne dépasse à 360 px, tout tient sans défiler à 360 × 640 pour une salle de deux joueurs.
3. **Copie** (`copierCode` dans `invitation.ts`) : `navigator.clipboard.writeText(code)`, **majuscules, sans espace**, rien d'autre (ni lien, ni titre, ni pseudo).
4. **Retour** : phrase **« Code copié »** dans la zone `aria-live="polite"` existante (3 s, comme « Lien copié »), icône en coche pendant la même durée.
5. **Secours** : si le presse-papiers est refusé ou absent (aucune fausse confirmation), le code s'affiche dans un **champ en lecture seule** « Code de la salle » (« Copie le code à la main. »), qui **se sélectionne en entier** au toucher — comme le lien. **Un seul champ à la fois** (le dernier refus gagne) ; une copie qui réussit ensuite l'efface.
6. **Textes** (`fr.ts`, tutoiement, ≤ 15 mots) : `salle.copierCode`, `salle.codeCopie`, `salle.codeEtiquette`, `salle.copierCodeAMain`.

## Codes d'erreur → action

Aucun appel d'API : aucun code d'erreur. Seul cas d'échec : le presse-papiers (refus de l'autorisation, page non sécurisée, vieux navigateur) → le secours ci-dessus.

## Preuves

- Unitaires (`invitation.test.ts`, `composants.test.ts`) : `copierCode` (majuscules, sans espace, refus, navigateur sans presse-papiers) ; `BoutonCopierCode` (nom, icône cachée, coche sans changer de nom, événement) ; `CodeSalle` (titre lettre par lettre, slot hors du titre).
- Composant (`parcours.test.ts`, routeur, stores, cache, faux back fidèle au contrat) : le bouton est rond, 48 px, icône cachée, et « Inviter » reste le seul bouton principal ; copie du code seul, annonce, coche, aucun partage ni champ, uuid absent ; coche et phrase effacées après 3 s ; presse-papiers refusé ou absent → champ sélectionnable ; une copie réussie efface le champ ; un seul champ à la fois.
- Bout en bout (`e2e/salle.spec.ts`, faux back) : **permissions presse-papiers Playwright** (`clipboard-read` / `clipboard-write`), le code lu dans le presse-papiers est celui de la salle ; cible ≥ 44 px, sans défiler à 360 × 640, axe sans violation dans les deux thèmes (avant, pendant la coche, et en secours) ; secours : champ sélectionné (0 → 6) ; iPhone (`@webkit`). **`make e2e-reel`** : contre le **vrai back**, le code copié est collé à l'accueil d'un second joueur, qui entre dans la même salle.
- Captures lues : `captures/copier-code-*.png`, `copier-code-copie-*.png`, `copier-code-a-la-main-360x640.png` (360 × 640 et 1280 × 800, clair et sombre).

## Hors périmètre

Copier le code **long** au clavier, un code QR, un partage direct du code seul par la feuille du téléphone (« Inviter » partage déjà le lien), copier depuis l'accueil.
