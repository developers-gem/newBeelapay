#!/usr/bin/env bash
# Builds the phone app's demo for the browser and puts it in the website, where
# visitors can try it at /app-preview/. Needs Flutter. Run it after changing the app.
set -euo pipefail
cd "$(dirname "$0")/../../mobile"
out="../web/client/public/app-preview"

flutter build web --release --no-web-resources-cdn --no-tree-shake-icons
rm -rf "$out"
mkdir -p "$out/canvaskit"
cp build/web/{index.html,flutter_bootstrap.js,main.dart.js} "$out/"
cp build/web/canvaskit/canvaskit.{js,wasm} "$out/canvaskit/"
cp -r build/web/assets "$out/assets"
rm -f "$out/assets/NOTICES"
# The engine downloads Roboto from Google unless a family of that name exists.
node -e "
  const fs = require('fs'), f = '$out/assets/FontManifest.json', fonts = JSON.parse(fs.readFileSync(f, 'utf8'));
  fonts.push({ ...fonts.find((x) => x.family === 'NotoSans'), family: 'Roboto' });
  fs.writeFileSync(f, JSON.stringify(fonts));
"
du -sh "$out"
