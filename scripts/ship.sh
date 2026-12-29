#!/bin/bash
# Publishes the present state if it builds and loads: scripts/ship.sh "message"
# The check runs on an exported copy of exactly what is staged, so work going on in the folder cannot slip in or break it.
set -e
cd "$(dirname "$0")/.."
git add -A
t=$(mktemp -d); git checkout-index -a --prefix="$t/"; ln -s "$PWD/node_modules" "$t/node_modules"
tree=$(git write-tree)
(cd "$t" && npx vite build 2>&1 | tail -1)
mkdir "$t/site"; ln -s "$t/dist" "$t/site/three-scape"
(cd "$t/site" && exec python3 -m http.server 5313 >/dev/null 2>&1) & srv=$!
trap 'kill $srv 2>/dev/null' EXIT
sleep 1
node scripts/shot.mjs --url http://localhost:5313/three-scape/ --views hero,inside --hour 13 --out shots/ship --timeout 150 | grep -v NonIndexed | tee "$t/log"
grep -q "errors/warnings: 0" "$t/log" || { echo "NOT SHIPPED"; exit 1; }
c=$(git commit-tree "$tree" -p HEAD -m "$1" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>")
git update-ref refs/heads/main "$c"
git push origin main 2>&1 | tail -1
