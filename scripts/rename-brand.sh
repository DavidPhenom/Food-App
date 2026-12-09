#!/usr/bin/env bash
# Rename the product's display name everywhere it is shown (app, server messages, PWA manifest, docs).
#   scripts/rename-brand.sh "NewName"           -> dry run: lists what would change
#   scripts/rename-brand.sh "NewName" --apply   -> does it
# Only the display word "FoodVerse" is replaced. Lower-case technical names are left alone on purpose:
# storage keys, demo accounts (@foodverse.app), file names and env prefixes, so existing saved data keeps working.
# Change those later, deliberately, once the real domain is known.
set -euo pipefail
NEW="${1:?usage: rename-brand.sh NewName [--apply]}"; OLD="FoodVerse"; cd "$(dirname "$0")/.."
FILES=$(grep -rIl "$OLD" src server/src server/test public index.html docs *.md ../tests 2>/dev/null || true)
echo "$FILES" | grep -c . | xargs echo "files containing $OLD:"
if [ "${2:-}" = "--apply" ]; then
  for f in $FILES; do sed -i "s/$OLD/$NEW/g" "$f"; done
  echo "renamed to $NEW. Now run scripts/full-build.sh"
  echo "left alone (technical names): $(grep -rIoh 'foodverse[A-Za-z_.-]*' src server/src public index.html | sort -u | wc -l) lower-case names"
else echo "(dry run, nothing changed; add --apply)"; fi
