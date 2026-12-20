#!/usr/bin/env bash
# Fige le contrat du back : copie, AU COMMIT DONNE (pas de l'arbre de travail), le contrat REST (docs/api/openapi.json) et le
# contrat temps reel (docs/realtime : protocole, schemas JSON, exemples), et note ce commit dans api/SOURCE.md. Les types
# REST sont ensuite regeneres (make api-update le fait).
# Usage : ./scripts/api-update.sh <commit du back>   (le depot back est lu en lecture seule, jamais modifie)
set -euo pipefail

ref="${1:?Donne le commit du back : ./scripts/api-update.sh <sha>}"
racine="$(cd "$(dirname "$0")/.." && pwd)"
back="${BACK_DIR:-$racine/../jeux-back}"

[ -d "$back/.git" ] || { echo "Depot back introuvable : $back (variable BACK_DIR)"; exit 1; }

sha="$(git -C "$back" rev-parse --verify "$ref^{commit}")"
mkdir -p "$racine/api"
git -C "$back" show "$sha:docs/api/openapi.json" > "$racine/api/contract.json"

# Contrat temps reel : on repart d'un dossier vide (un fichier retire du back doit disparaitre ici).
rm -rf "$racine/api/realtime"
mkdir -p "$racine/api/realtime"
git -C "$back" archive "$sha" docs/realtime/protocole.md docs/realtime/schemas docs/realtime/examples \
  | tar -x --strip-components=2 -C "$racine/api/realtime"

empreinte="$(sha256sum "$racine/api/contract.json" | cut -d' ' -f1)"
empreinte_temps_reel="$(cd "$racine/api/realtime" && find . -type f | LC_ALL=C sort | xargs sha256sum | sha256sum | cut -d' ' -f1)"
sujet="$(git -C "$back" log -1 --format=%s "$sha")"
date_commit="$(git -C "$back" log -1 --format=%cI "$sha")"

cat > "$racine/api/SOURCE.md" <<FIN
# Contrat du back (REST et temps réel), copie figée

Fichiers générés par \`make api-update ref=<sha>\` : ne pas modifier à la main. Le contrat est la propriété du dépôt back ; \`api/contract.json\` (REST) et \`api/realtime/\` (WebSocket) en sont des copies à un commit précis. \`src/api/schema.d.ts\` est tiré du contrat REST (ADR 0002) ; les tests rejouent les exemples de \`api/realtime/examples/\` contre les schémas de \`api/realtime/schemas/\`.

- Dépôt : \`jeux-back\`, fichiers \`docs/api/openapi.json\` et \`docs/realtime/{protocole.md,schemas/,examples/}\`
- Commit : \`$sha\`
- Date du commit : $date_commit
- Sujet : $sujet
- sha256 (contrat REST) : \`$empreinte\`
- sha256 (contrat temps réel, empreinte de la liste des fichiers) : \`$empreinte_temps_reel\`

\`make api-verify\` échoue si \`api/contract.json\` ou \`api/realtime/\` ne correspondent plus à ces empreintes, ou si \`src/api/schema.d.ts\` n'est pas celui que le contrat REST produit.
FIN

echo "Contrat figé au commit ${sha:0:7} du back (REST ${empreinte:0:12}…, temps réel ${empreinte_temps_reel:0:12}…)."
