#!/usr/bin/env bash
# One-shot local development bootstrap:
#   1. Copies each app's .env.example to .env (skips if .env already exists).
#   2. Installs all workspace dependencies.
#   3. Prints the next manual steps (starting Docker services + migrations),
#      since those require Docker/Postgres/Mongo to actually be running.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

for app in api client ../mobile; do
  if [ -f "$app/.env.example" ] && [ ! -f "$app/.env" ]; then
    cp "$app/.env.example" "$app/.env"
    echo "Created $app/.env from .env.example"
  fi
done

# A random password for the first super admin, unless one is already set.
if grep -q '^SUPER_ADMIN_PASSWORD=$' api/.env; then
  password=$(openssl rand -hex 10)
  sed -i.bak "s/^SUPER_ADMIN_PASSWORD=$/SUPER_ADMIN_PASSWORD=$password/" api/.env && rm api/.env.bak
fi

echo "Installing workspace dependencies (npm workspaces: client, api, packages/*)..."
npm install

cat <<'EOF'

Next steps:
  1. Start local services:
     docker compose -f infrastructure/docker/docker-compose.yml up -d mongodb postgres-ledger
  2. Apply ledger migrations:
     npm run migrate:ledger
  3. Start the API:
     npm run dev:api
  4. Start the website and web app (separate terminal):
     npm run dev:web     # http://localhost:5173, the app at /app, administration at /admin
     The super admin's phone number and password are in api/.env (SUPER_ADMIN_...).
  5. (Flutter) ../mobile requires the Flutter SDK installed locally —
     see ../mobile/README.md for its own setup and verification status.
EOF
