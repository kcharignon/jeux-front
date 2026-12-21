# JF-016 — Lancer une partie depuis la salle

**Type** : fonctionnalité. **Attend** : JB-008 (catalogue, lancement) et JB-017 (« Dessine des mots » en direct), fusionnés (back `5f4be48`). **Issue** : `kcharignon/jeux-front#19`. **Pour** : JF-007, qui remplira l'écran de jeu.

## Contexte

La salle sait qui est là et le suit en direct (JF-006). Il manque le geste qui fait d'une salle une soirée : choisir un jeu et le lancer. Ce ticket ajoute ce geste, l'arrivée dans une partie déjà lancée, et la fin de partie. **Le jeu lui-même (le dessin, les devinettes, les messages `game.*`) vient avec JF-007** : l'écran de jeu reste provisoire.

## À faire (fait)

1. **Contrat figé au commit `5f4be48` du back** (`make api-update ref=5f4be48`). Nouveautés absorbées : le code d'erreur `PAS_DEVINEUR` (REST), l'événement de salle `partie.terminee` (la salle est libre : `Salle.partie` redevient `null`), les messages `game.*` et leurs schémas (`api/realtime/schemas/game.*.json`, `games/dessine-des-mots/`), quatre codes d'erreur temps réel (`PARTIE_INTROUVABLE`, `ACTION_ILLEGALE`, `PAS_DEVINEUR`, `PARTIE_TERMINEE`).
2. **Le lecteur de messages connaît `partie.terminee` et ignore les `game.*`** (`protocole.ts`) : un `game.*` est « inconnu » tant que JF-007 n'est pas fait, valide ou non, et rien de sa charge n'entre dans l'état (`protocole.test.ts`, qui rejoue aussi les 98 exemples du back). `appliquerEvenement` libère la salle à `partie.terminee`, mais seulement si l'identifiant est celui de la partie courante (une fin en retard ne touche pas la suivante).
3. **Catalogue** (`jeu/requetes.ts`) : `GET /api/v1/jeux`, lu **une fois par arrivée** dans la salle (frais 15 minutes). Les nombres de joueurs viennent de lui, jamais du front.
4. **Lancement** (`useLancerPartieMutation`) : `POST /api/v1/salles/{code}/parties` avec `{jeu}`, la salle rendue est écrite dans les caches **sans rappel** ; le direct dit la même chose aux autres (`partie.lancee`).
5. **Dans la salle** (`LancementPartie.vue`, dans `EcranSalle`) : les jeux avec « De 2 à 8 joueurs ». L'**hôte** a « Lancer Dessine des mots », actif avec le bon nombre de joueurs ; **grisé, il dit pourquoi juste dessous** (« Il faut au moins 2 joueurs. », relié au bouton par `aria-describedby`). Les autres lisent « L'hôte va lancer la partie. ». Quand une partie est en cours : « Une partie de … est en cours. » et « Retour dans la partie ». **Un seul bouton principal** (`actionPrincipale`) : « Retour dans la partie », sinon « Lancer… » pour l'hôte qui peut, sinon « Inviter » (les autres deviennent secondaires). Une panne du catalogue ne se montre qu'à l'hôte (« Réessayer »).
6. **Qui voit quoi autour d'une partie** (`useEcranDeJeu`, un seul observateur) : à l'**arrivée** (lien, rechargement, arrivée tardive) une partie en cours amène à `/salle/:code/jeu` (remplacement d'adresse, pas d'empilement) ; une partie **lancée sous nos yeux** y amène tout le monde ; **retourner à la salle est un choix** (la partie ne reprend pas le joueur) ; une partie qui **finit** pendant qu'on est sur l'écran de jeu le laisse sur « La partie est finie. » ; une adresse de jeu sans partie ramène à la salle.
7. **Fin de partie** (`EcranJeu.vue`) : l'hôte a « Rejouer » (même jeu, relance le `POST`) et « Retour à la salle » ; les autres lisent « L'hôte peut relancer une partie. » et ont « Retour à la salle » comme seul bouton. « Rejouer » grisé avec la raison quand il ne reste pas assez de joueurs.
8. **Une seule page pour la salle et son jeu** : la route `/salle/:code/:ecran(jeu)?` remplace les deux routes. Passer de l'un à l'autre ne remonte rien : même connexion en direct, aucune nouvelle arrivée, aucune relecture (`JeuView.vue` disparaît, `EcranJeu.vue` prend sa place). Le chemin de retour d'un joueur sans pseudo (`/salle/<code>/jeu`) est ramené à la salle.
9. **Textes** (`fr.ts`, section `jeu`, table `errors` : `PAS_DEVINEUR`), tableau des codes complété dans `docs/principes-produit.md` (PAS_HOTE, PARTIE_EN_COURS, JEU_INCONNU, NOMBRE_DE_JOUEURS_INVALIDE, PARTIE_INTROUVABLE, ACTION_ILLEGALE, PAS_DEVINEUR, PARTIE_TERMINEE) et règles produit de la section 5.
10. **`UiBouton`** : propriété `desactive` (grisé, curseur interdit, sans l'air d'attendre une réponse comme `chargement`).

## Preuves

- **Unitaires** : règles de lancement et action principale (`jeu/lancement.test.ts`) ; observateur d'écran (`jeu/useEcranDeJeu.test.ts` : arrivée, lancement, retour choisi, fin, rejouer, reprise) ; composants (`composants/jeu.test.ts`) ; parcours complets avec routeur, cache, session et faux temps réel réels (`temps-reel/direct.test.ts`, bloc « la partie » : lancer, arrivée et rechargement en pleine partie, fin et « Rejouer », hôte seul, refus du back, `game.*` ignorés, un seul ticket et un seul catalogue pendant les allers-retours) ; protocole et faux serveurs contre les schémas figés.
- **Bout en bout** (`e2e/lancer-une-partie.spec.ts`, deux et trois navigateurs, faux back et faux serveur temps réel partagés, 360 × 640) : hôte seul grisé puis allumé à l'arrivée d'un ami ; lancer, jeu chez les deux, fin, « Rejouer », retour à la salle ; rechargement en pleine partie et arrivée tardive ; refus du back. Le bouton principal est **entièrement visible sans défiler**, sans débordement horizontal, axe sans violation (clair et sombre).
- **Captures lues** (`captures/lancer-*`, 360 × 640 et 1280 × 800, clair et sombre) : hôte seul, hôte prêt, invité, partie en cours, salle avec « Retour dans la partie », fin côté hôte et côté invité.
- `make quality`, `make e2e`, `make audit`, `make api-verify` verts ; seuils de couverture non baissés.

## Points d'attention pour le back

- **`PAS_ASSEZ_DE_JOUEURS` n'existe pas dans le contrat** : le refus d'un lancement à un mauvais nombre de joueurs est `NOMBRE_DE_JOUEURS_INVALIDE` (422), déjà traduit. Le front grise le bouton d'après `joueursMin` / `joueursMax` du catalogue et affiche quand même le refus du back si son écran était en retard.
- **Le front ne sait pas qui joue et qui regarde** : `Salle.partie` ne donne que `{jeu, id}`. Un arrivé en retard et un joueur voient le même écran provisoire ; la distinction viendra avec `game.snapshot` (JF-007).
- **Rien n'a été essayé contre le vrai back** (même réserve que JF-006) : `make start` + `make realtime` côté back puis `make e2e-reel`. Les faux serveurs sont validés contre les schémas, pas contre `app:realtime:run`.

## Hors périmètre (fait ensuite dans [JF-007](JF-007-ecrans-du-jeu.md) : l'écran de jeu, les messages `game.*`, la liste de qui joue et de qui regarde)

L'écran de jeu lui-même, les messages `game.join` / `game.action` / `game.snapshot` / `game.event` / `game.dessin` et leurs types (JF-007) ; le choix du jeu à la création de la salle ; la liste de qui joue et de qui regarde.
