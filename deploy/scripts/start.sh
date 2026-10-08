#!/usr/bin/env bash
# Starts the full local stack and waits for the API to become healthy.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/deploy/compose/docker-compose.yml"
ENV_FILE="${ROOT_DIR}/.env"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "→ creating .env from .env.example"
  cp "${ROOT_DIR}/.env.example" "${ENV_FILE}"
fi

docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d --build "$@"

echo "→ waiting for API health"
for _ in $(seq 1 60); do
  if curl -fsS "http://localhost:${API_PORT:-8080}/healthz" >/dev/null 2>&1; then
    echo "✓ API is healthy"
    echo "→ seeding demo data (ignored if it already exists)"
    docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T api /app/issues seed >/dev/null 2>&1 \
      && echo "✓ demo data ready" \
      || echo "· seed skipped (workspace already exists)"
    echo "  web:   http://localhost:${WEB_PORT:-3000}"
    echo "  api:   http://localhost:${API_PORT:-8080}"
    echo "  nginx: http://localhost:${NGINX_PORT:-8090}"
    echo "  login: ada@acme.test / password123"
    exit 0
  fi
  sleep 2
done
echo "✗ API did not become healthy in time" >&2
exit 1
