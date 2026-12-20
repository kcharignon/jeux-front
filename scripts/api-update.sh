#!/usr/bin/env bash
# Fige le contrat du back : copie docs/api/openapi.json du depot back AU COMMIT DONNE (pas de l'arbre de travail),
# et note ce commit dans api/SOURCE.md. Les types sont ensuite regeneres (make api-update le fait).
# Usage : ./scripts/api-update.sh <commit du back>   (le depot back est lu en lecture seule, jamais modifie)
set -euo pipefail

ref="${1:?Donne le commit du back : ./scripts/api-update.sh <sha>}"
racine="$(cd "$(dirname "$0")/.." && pwd)"
back="${BACK_DIR:-$racine/../jeux-back}"

[ -d "$back/.git" ] || { echo "Depot back introuvable : $back (variable BACK_DIR)"; exit 1; }

sha="$(git -C "$back" rev-parse --verify "$ref^{commit}")"
mkdir -p "$racine/api"
git -C "$back" show "$sha:docs/api/openapi.json" > "$racine/api/contract.json"

empreinte="$(sha256sum "$racine/api/contract.json" | cut -d' ' -f1)"
sujet="$(git -C "$back" log -1 --format=%s "$sha")"
date_commit="$(git -C "$back" log -1 --format=%cI "$sha")"

cat > "$racine/api/SOURCE.md" <<FIN
# Contrat REST du back, copie figée

Fichier généré par \`make api-update ref=<sha>\` : ne pas modifier à la main. Le contrat est la propriété du dépôt back ; \`api/contract.json\` en est une copie à un commit précis, dont \`src/api/schema.d.ts\` est tiré (ADR 0002).

- Dépôt : \`jeux-back\`, fichier \`docs/api/openapi.json\`
- Commit : \`$sha\`
- Date du commit : $date_commit
- Sujet : $sujet
- sha256 : \`$empreinte\`

\`make api-verify\` échoue si \`api/contract.json\` ne correspond plus à cette empreinte, ou si \`src/api/schema.d.ts\` n'est pas celui que ce contrat produit.
FIN

echo "Contrat figé au commit ${sha:0:7} du back (sha256 ${empreinte:0:12}…)."
