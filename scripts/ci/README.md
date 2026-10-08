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

Keep CI helper scripts in this folder so the workflow stays thin, and document
them here.
