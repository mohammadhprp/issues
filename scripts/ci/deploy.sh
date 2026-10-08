#!/usr/bin/env bash
# Deploys prebuilt images from a container registry. Never builds from source.
#
# Usage:
#   scripts/ci/deploy.sh [IMAGE_TAG]
#
# Config (environment variables):
#   IMAGE_TAG          tag to deploy (argument overrides it). Pin to a git SHA.
#                      Default: latest
#   IMAGE_REGISTRY     registry/namespace holding issues-backend and issues-web.
#                      Default: ghcr.io/mohammadhprp
#   REGISTRY_USER      optional; with REGISTRY_TOKEN runs `docker login`
#   REGISTRY_TOKEN     optional; token/PAT with read:packages
#   REGISTRY_HOST      optional; login host. Default: first segment of IMAGE_REGISTRY
#   ENV_FILE           compose env file. Default: <repo>/.env (must exist)
#   HEALTH_TIMEOUT     seconds to wait for services to become healthy. Default: 180
#
# Rollback: rerun with the previous tag, e.g. scripts/ci/deploy.sh <previous-sha>
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_BASE="${ROOT_DIR}/deploy/compose/docker-compose.prod.yml"
COMPOSE_REGISTRY="${ROOT_DIR}/deploy/compose/docker-compose.registry.yml"
ENV_FILE="${ENV_FILE:-${ROOT_DIR}/.env}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-180}"

if [[ $# -gt 0 ]]; then
  IMAGE_TAG="$1"
fi
export IMAGE_TAG="${IMAGE_TAG:-latest}"
export IMAGE_REGISTRY="${IMAGE_REGISTRY:-ghcr.io/mohammadhprp}"
REGISTRY_HOST="${REGISTRY_HOST:-${IMAGE_REGISTRY%%/*}}"

compose() {
  docker compose \
    -f "${COMPOSE_BASE}" \
    -f "${COMPOSE_REGISTRY}" \
    --env-file "${ENV_FILE}" \
    "$@"
}

fail() {
  echo "✗ $*" >&2
  exit 1
}

command -v docker >/dev/null 2>&1 || fail "docker is not installed"
docker compose version >/dev/null 2>&1 || fail "docker compose v2 is required"

[[ -f "${ENV_FILE}" ]] || fail "missing ${ENV_FILE}; create it from .env.example with real secrets"
if grep -q "change-me" "${ENV_FILE}"; then
  fail "${ENV_FILE} still contains 'change-me' placeholder secrets"
fi

echo "→ deploying ${IMAGE_REGISTRY}/issues-{backend,web}:${IMAGE_TAG}"

if [[ -n "${REGISTRY_TOKEN:-}" ]]; then
  [[ -n "${REGISTRY_USER:-}" ]] || fail "REGISTRY_USER is required with REGISTRY_TOKEN"
  echo "→ logging in to ${REGISTRY_HOST}"
  printf '%s' "${REGISTRY_TOKEN}" | docker login "${REGISTRY_HOST}" -u "${REGISTRY_USER}" --password-stdin >/dev/null
fi

echo "→ pulling images"
compose pull

echo "→ starting stack (no local builds)"
compose up -d --no-build --remove-orphans --wait --wait-timeout "${HEALTH_TIMEOUT}"

echo "→ running images"
compose images api web

echo "✓ deployed ${IMAGE_TAG}"
