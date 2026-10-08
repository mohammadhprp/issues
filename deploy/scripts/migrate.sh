#!/usr/bin/env bash
# Runs database migrations against the running api container (or a local binary).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

if docker compose -f "${ROOT_DIR}/deploy/compose/docker-compose.yml" ps api 2>/dev/null | grep -q api; then
  docker compose -f "${ROOT_DIR}/deploy/compose/docker-compose.yml" exec -T api /app/issues migrate
else
  (cd "${ROOT_DIR}/backend" && go run ./cmd/api migrate)
fi
