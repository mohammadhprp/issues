#!/usr/bin/env bash
# Seeds demo data by running `api seed` in the api container, or locally when the
# container is not running.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/deploy/compose/docker-compose.yml"

if docker compose -f "${COMPOSE_FILE}" ps api 2>/dev/null | grep -q api; then
  echo "→ seeding via docker compose (api container)"
  docker compose -f "${COMPOSE_FILE}" exec -T api /app/issues seed
else
  echo "→ api container not running; seeding locally"
  (cd "${ROOT_DIR}/backend" && go run ./cmd/api seed)
fi

echo "✓ seed complete — sign in with ada@acme.test / password123"
