#!/bin/sh
# Bygger content/ki.js og content/altinn.js på nytt fra .bacpac-eksportene i repoene.
# Bruk: tools/oppdater-innhold.sh [sti/til/ki.bacpac] [sti/til/altinn.bacpac]
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
KI="${1:-$(ls -t "$HOME"/ki.norge.no/*.bacpac | head -1)}"
ALTINN="${2:-$(ls -t "$HOME"/info.altinn.no/*.bacpac | head -1)}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
for pair in "ki:$KI" "altinn:$ALTINN"; do
  name="${pair%%:*}"; file="${pair#*:}"
  echo "== $name fra $file"
  mkdir -p "$WORK/bac-$name" && (cd "$WORK/bac-$name" && unzip -oq "$file")
  (cd "$WORK" && python3 "$HERE/extract.py" "bac-$name" "$name.pkl" | head -1 && python3 "$HERE/build.py" "$name")
done
