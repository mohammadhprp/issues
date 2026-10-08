# scripts/ci

Helpers used by continuous integration.

CI is defined in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) and
runs three jobs on every push and pull request:

1. **backend** — `go build`, `go vet`, `go test` (uses `./tests/...` when that
   directory exists, otherwise `./...`).
2. **frontend** — `pnpm install --frozen-lockfile`, typecheck, lint, test, build.
3. **docker** — builds the backend and web images (no push).

Equivalent local commands:

```bash
# backend
cd backend && go build ./... && go vet ./... && go test ./...

# frontend
cd web && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

## deploy.sh

Deploys prebuilt `issues-backend` and `issues-web` images from a container
registry (default `ghcr.io/mohammadhprp`). It never builds from source on the
target host. It uses the prod compose file plus
[`deploy/compose/docker-compose.registry.yml`](../../deploy/compose/docker-compose.registry.yml),
which replaces the `build:` blocks with `image:` references.

```bash
# deploy a pinned image tag (recommended: the git SHA CI published)
IMAGE_TAG=3f2a9c1 scripts/ci/deploy.sh

# or pass the tag as an argument
scripts/ci/deploy.sh 3f2a9c1

# private registry: log in first
REGISTRY_USER=gvs REGISTRY_TOKEN=$GHCR_PAT scripts/ci/deploy.sh 3f2a9c1
```

What it does:

1. Requires `.env` (set real secrets; it does not copy `.env.example`) and fails if
   any `change-me` placeholder is left in it.
2. Optionally runs `docker login` when `REGISTRY_TOKEN` is set.
3. `compose pull`, then `compose up -d --no-build --wait`. The API runs
   migrations on startup.
4. Waits for health checks and prints the running images.

Configuration variables: `IMAGE_TAG`, `IMAGE_REGISTRY`, `REGISTRY_USER`,
`REGISTRY_TOKEN`, `REGISTRY_HOST`, `ENV_FILE`, `HEALTH_TIMEOUT`. See the header of
the script.

**Rollback:** rerun with the previous tag, e.g. `scripts/ci/deploy.sh <previous-sha>`.

Requirements on the publish side:

- Images must be pushed as `${IMAGE_REGISTRY}/issues-backend:<sha>` and
  `${IMAGE_REGISTRY}/issues-web:<sha>`. The `ci.yml` docker job only builds with
  `push: false` today, so a publish step is still needed.
- `NEXT_PUBLIC_API_URL` is baked into the web bundle at build time. The web image
  must be built with the public API URL it will be deployed behind. Changing it at
  deploy time has no effect.
- Compose v2.24.4 or newer is required (the override uses `!reset`).

Keep CI helper scripts in this folder so the workflow stays thin, and document
them here.
