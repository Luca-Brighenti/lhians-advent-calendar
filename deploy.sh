#!/usr/bin/env bash
# Builds the app and lays it out at the repo root for GitHub Pages.
# Last year's calendar stays at /2025 (it reuses css/, js/, assets/ and config.js at the root).
set -euo pipefail
cd "$(dirname "$0")"
(cd app && npm ci --silent && npm run build)
rm -rf _app tex
cp -r dist/_app dist/tex .
cp dist/404.html 404.html
cp dist/404.html index.html
cp dist/robots.txt robots.txt 2>/dev/null || true
touch .nojekyll
echo "Built. Commit and push to publish."
