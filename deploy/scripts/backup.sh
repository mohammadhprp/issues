#!/usr/bin/env bash
# Dumps the PostgreSQL database to a timestamped gzip file.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env"
[[ -f "${ENV_FILE}" ]] && set -a && . "${ENV_FILE}" && set +a

OUT_DIR="${1:-${ROOT_DIR}/backups}"
mkdir -p "${OUT_DIR}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="${OUT_DIR}/issues-${STAMP}.sql.gz"

docker compose -f "${ROOT_DIR}/deploy/compose/docker-compose.yml" exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-issues}" "${POSTGRES_DB:-issues}" | gzip > "${OUT}"

echo "✓ backup written to ${OUT}"
