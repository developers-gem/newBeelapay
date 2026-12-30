#!/usr/bin/env bash
# Runs the same checks CI runs (lint + test for api/web, web production
# build). Does not require Docker. Ledger migrations against a real
# PostgreSQL are a separate, optional step (see README) since they need a
# running Postgres instance.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> API: lint"
npm run lint --workspace=api

echo "==> API: test"
npm run test --workspace=api

echo "==> Web: lint"
npm run lint --workspace=client

echo "==> Web: test"
npm run test --workspace=client

echo "==> Web: production build"
npm run build --workspace=client

echo
echo "All checks passed."
