#!/usr/bin/env bash
# Checks the health of the running Issues stack.
#
# Exit code 0 = all checked services healthy; 1 = at least one failure.
# Host ports default to the Compose values and can be overridden via .env or the
# environment.
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/deploy/compose/docker-compose.yml"
ENV_FILE="${ROOT_DIR}/.env"
if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  . "${ENV_FILE}"
  set +a
fi

API_URL="http://localhost:${API_PORT:-8080}"
WEB_URL="http://localhost:${WEB_PORT:-3000}"
NGINX_URL="http://localhost:${NGINX_PORT:-8090}"

fail=0

check_http() {
  local name="$1" url="$2"
  if curl -fsS --max-time 5 "${url}" >/dev/null 2>&1; then
    echo "  ✓ ${name} (${url})"
  else
    echo "  ✗ ${name} (${url})"
    fail=1
  fi
}

echo "→ HTTP health"
check_http "api liveness"  "${API_URL}/healthz"
check_http "api readiness" "${API_URL}/readyz"
check_http "web"           "${WEB_URL}/"
check_http "nginx proxy"   "${NGINX_URL}/healthz"

echo "→ database"
if docker compose -f "${COMPOSE_FILE}" exec -T postgres pg_isready >/dev/null 2>&1; then
  echo "  ✓ postgres"
else
  echo "  ✗ postgres (container not running?)"
  fail=1
fi

echo "→ object storage"
if curl -fsS --max-time 5 "http://localhost:${MINIO_PORT:-9000}/minio/health/live" >/dev/null 2>&1; then
  echo "  ✓ minio"
else
  echo "  ✗ minio (or not exposed)"
  fail=1
fi

if [[ "${fail}" -eq 0 ]]; then
  echo "✓ all checks passed"
else
  echo "✗ some checks failed" >&2
fi
exit "${fail}"
