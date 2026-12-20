# JF-012 — Changer de pseudo, même après avoir rejoint une salle

**Type** : fonctionnalité. **Attend** : **JB-013** du back (`PUT /api/v1/moi/pseudo`, `changerPseudo`), contrat figé au commit `d201955`. **Décision du propriétaire du 2026-12-20** : chacun peut changer son pseudo, même dans une salle ; elle remplace la décision par défaut « pas de Changer de pseudo après coup ».

## Contexte

Le joueur a un pseudo (celui du premier passage). `PUT /api/v1/moi/pseudo` `{pseudo}` le remplace **et** remplace celui qu'il porte dans sa salle courante, en un seul geste (tout ou rien). La réponse est `Moi` (pseudo et salle courante à jour) : le front remplace ses caches avec elle, **sans second appel**. Hors salle, le pseudo servira pour la prochaine salle. Changer seulement la casse (`Lea` → `LEA`) est permis ; un pseudo libéré par un autre peut être repris tout de suite.

## Parcours (gestes)

| Parcours | Gestes | Appels |
|---|---|---|
| Se renommer dans une salle | **3** : toucher sa ligne, écrire, Enregistrer | `PUT /moi/pseudo` seul |
| Se renommer sans salle (accueil) | **3** : « Changer de pseudo », écrire, Enregistrer | `PUT /moi/pseudo` seul |
| Pseudo pris par un autre | texte sous le champ, le dialogue reste ouvert : écrire un autre, Enregistrer | `PUT` → `409` → `PUT` |
| Voir un autre se renommer | **0** | lecture régulière de la salle (3 s) |

## Routes du contrat utilisées

| `operationId` | Route | Réponses lues |
|---|---|---|
| `changerPseudo` | `PUT /api/v1/moi/pseudo` `{pseudo}` (`ChangerPseudoCorps`) | `200` `Moi` ; `400` `REQUETE_INVALIDE` ; `401` ; `409` `PSEUDO_DEJA_PRIS` ; `422` `PSEUDO_INVALIDE` ; `429` (`Retry-After`) ; `default` |

## À faire (fait)

1. **Mutation** `useChangerPseudoMutation` (`src/fonctionnalites/session/changerPseudo.ts`) : `PUT`, puis `setQueryData(['moi'], moi)`, `setQueryData(['salle', code], moi.salleCourante)` et `sj.pseudo` (le pseudo à pré-remplir, suivi par les autres onglets). Aucun appel de plus.
2. **Dialogue** `DialogueChangerPseudo.vue` (`<dialog>` natif, comme « Quitter la salle ? ») : titre « Changer de pseudo », champ **prérempli** et focalisé, **un seul bouton principal** (« Enregistrer »), « Annuler » discret ; Échap et le fond ferment. Le formulaire est recréé à chaque ouverture (champ rempli, erreur effacée). Un pseudo identique à l'actuel ferme sans appel. Le formulaire est celui du pseudo (`PseudoFormulaire`, `contexte="changement"`) : validation locale en points de code, `PSEUDO_INVALIDE` et `PSEUDO_DEJA_PRIS` **sous le champ**, le reste dans un panneau avec « Réessayer » (décompte de `Retry-After`).
3. **Gestes** : **toucher sa propre ligne** dans la liste (un bouton : pion, pseudo, « toi », petit crayon, texte masqué « Changer de pseudo » pour un lecteur d'écran) ; sur l'accueil, un lien discret « Changer de pseudo » sous « Salut Léa ». Une phrase brève « Pseudo changé. » dans la zone `aria-live` de la salle.
4. **Texte d'un pseudo pris au changement** : « Quelqu'un a déjà ce pseudo dans cette salle. Ton pseudo n'a pas changé. Choisis-en un autre. » (le texte de l'arrivée dit « pour entrer », il ne convient pas ici). Aucun nouveau code du back.
5. **Le pseudo n'est plus une clé** dans `Salle.joueurs` : la liste est clée par la **place** (l'ordre d'arrivée ne bouge pas), « c'est moi » reste `estMoi`. Les annonces `aria-live` ne prennent plus le pseudo pour identité : entre deux pseudos inchangés, ce qui disparaît et ce qui apparaît **au même endroit** est un changement (« Tom s'appelle maintenant Thomas. »), pas un départ suivi d'une arrivée (`annoncesDeDifference`, pure, par plus longue suite commune). Limite connue : un départ et une arrivée dans la même fenêtre de 3 s, à la même place, se lisent comme un changement.
6. **Autres onglets** : un événement `storage` sur `sj.pseudo` relit `moi` (l'accueil de l'autre onglet montre le nouveau pseudo).

## Codes d'erreur → action

| Code | Ce que voit le joueur | Action |
|---|---|---|
| `PSEUDO_DEJA_PRIS` (409) | texte sous le champ, le dialogue reste ouvert, texte gardé | écrire un autre pseudo |
| `PSEUDO_INVALIDE` (422) | texte sous le champ (aussi refusé en local, sans appel) | corriger |
| `TROP_DE_REQUETES` (429) | panneau dans le dialogue, décompte | **Réessayer** actif après le délai |
| `REQUETE_INVALIDE`, `ERREUR_INTERNE`, réseau | panneau dans le dialogue, champ gardé | **Réessayer** |
| `NON_AUTHENTIFIE` (401) | traité par JF-004 (écran du pseudo) | |

## Preuves

- Unitaires : `annoncesDeDifference` (changement, changement de casse, deux changements, changement et arrivée, changement et départ à deux endroits, soi-même jamais annoncé, pseudos pièges).
- Composant (`src/fonctionnalites/session/changerPseudo.test.ts`, routeur, stores, cache et garde réels, faux back fidèle au contrat) : le dialogue s'ouvre sur sa ligne, champ rempli et focalisé, un seul bouton principal ; un seul `PUT`, même à double toucher, aucun appel de plus, même place ; casse seule permise ; `409` sous le champ puis un autre pseudo ; pseudo libéré repris ; trop court sans appel ; `422` ; identique sans appel ; Annuler et Échap ; `429` ; pseudo piège en texte ; `401` ; un autre membre se renomme (annonce, même place) ; autre onglet ; accueil (sans salle, la prochaine salle porte le nouveau nom).
- Bout en bout (`e2e/salle.spec.ts`, faux back) : dans une salle (axe dans les deux thèmes, 360 px, dialogue ouvert puis erreur), depuis l'accueil, et **deux navigateurs** (l'un se renomme, l'autre voit le nouveau nom à la même place) ; **`make e2e-reel`** : les mêmes parcours contre le **vrai back**, avec le `409` et le cas sans salle.
- Captures lues : `captures/changer-pseudo-*.png`, `pseudo-ligne-*.png`, `accueil-changer-360x640.png`, `changer-pseudo-accueil-360x640.png`.

## Hors périmètre

Renommer une salle, expulser un joueur, un pseudo différent par salle de son propre chef (le contrat ne le propose que pour corriger un pseudo pris à l'arrivée).
