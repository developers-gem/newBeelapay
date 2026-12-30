#!/usr/bin/env bash
# Builds the clickable prototype (website, phone app, web app, administration, with
# sample data and no server) into web/prototype/dist. Open it through any web server.
# The phone app comes from scripts/build-app-preview.sh, which needs Flutter.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d client/public/app-preview ] || { echo "Run scripts/build-app-preview.sh first."; exit 1; }
out=prototype/dist
npm run build:prototype --workspace=client
rm -rf "$out" && mkdir -p "$out"
cp -r client/dist-prototype "$out/site"
cp prototype/index.html packages/shared/brand/logo-white.svg "$out/" && mv "$out/logo-white.svg" "$out/logo.svg"
cp node_modules/@fontsource-variable/noto-sans/files/noto-sans-latin-wght-normal.woff2 "$out/noto.woff2"
echo "Ready: web/$out"
