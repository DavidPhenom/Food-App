#!/usr/bin/env bash
# Full build: app (single file + deploy-site), server bundle, server tests, zip with every built part.
set -e
cd "$(dirname "$0")/.."
node build.mjs
(cd server && node build.mjs && node --test --test-force-exit test/*.test.mjs 2>&1 | grep -E "^# (pass|fail)")
cp GAP-ANALYSIS-CHECK.md ../GAP-ANALYSIS-CHECK.md
cd .. && rm -f foodverse-app.zip app/_t*.mjs
zip -qr foodverse-app.zip app -x "app/node_modules/*" "app/server/data/*" "*/.env"
echo "zip: $(du -h foodverse-app.zip | cut -f1)"; unzip -l foodverse-app.zip | grep -cE "deploy-site/index.html|dist-single/artifact.html|server/dist/server.mjs"
