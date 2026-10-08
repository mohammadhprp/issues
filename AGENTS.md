# AGENTS.md

Guide for AI agents and humans working in this repository.

## What this is

**Issues** — a self-hosted, Jira/Plane-style Agile project-management workspace.
Modular monolith: one Go API + worker, one Next.js app, one PostgreSQL, one
S3-compatible store. No microservices.

## Repository layout

```
backend/            Go module (module path github.com/mohammadhprp/issues)
  cmd/api/          entrypoint: `issues serve|worker|migrate|seed`
  internal/
    auth/ workspace/ team/ project/ issue/ sprint/ wiki/ report/
    notification/ storage/ integration/{github,gitlab}/
    search/ activity/ outbox/ rbac/ seed/ server/ config/
    model/          GORM models (shared)
    db/             GORM connection + embedded SQL migrator
    platform/       apperr, httpx, log, crypto, jwtutil, cursor, ids
  db/migrations/    SQL migrations — THE schema source of truth
  tests/            all Go tests (external test packages)
  pkg/              reserved for importable helpers
web/                Next.js 16 / React 19 / Tailwind v4 app (pnpm)
  app/              routes (see docs/architecture/ui-routes.md)
  components/{ui,domain,shell,providers,board,issues,wiki,reports,settings,teams}
  features/{board,backlog,issues,sprints,wiki,reports,settings,teams,work,projects,home}
  lib/  types/  tests/{unit,e2e}/
deploy/             Dockerfiles, compose (base/dev/prod), nginx, caddy, scripts
docs/               api/ architecture/ integrations/ development/
scripts/            seed/ dev/ ci/
```

## Golden rules

1. **Backend owns truth.** Frontend permissions/validation are UX only.
2. **Migrations are mandatory.** Schema lives in `backend/db/migrations/*.sql`; GORM
   never AutoMigrates. Models must match the SQL.
3. **No dead buttons.** A visible action works or is clearly disabled with a reason.
4. **No fake data in production paths.** Seed data only via `api seed`.
5. **Don't overengineer.** Simplest design that satisfies the requirement.
6. **Every feature ends with tests.**

## Commands

```bash
make docker-up      # full stack (postgres, minio, api, web, nginx)
make api            # run Go API locally
make web            # run Next.js dev server
make migrate        # apply migrations
make seed           # seed demo data (ada@acme.test / password123)
make test           # backend tests (backend/tests/...) + frontend vitest
make lint           # go vet + eslint
```

Direct:

```bash
cd backend && go run ./cmd/api serve|worker|migrate|seed
cd backend && go test ./tests/...
cd web && pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

## Conventions

- Backend: see `docs/development/backend-conventions.md`. Each domain package has
  `repository.go` (GORM), `service.go` (rules), `handler.go` (thin HTTP), and exposes
  `NewRepository/NewService/NewHandler` + `(*Handler).Routes(r chi.Router)` with **flat
  absolute paths** (handlers compose on one router; do not use `r.Route`/`Mount`).
- Frontend: semantic design tokens only (no hardcoded colors); reuse `components/ui`
  primitives; server state via TanStack Query; URL owns filter/sort state; optimistic
  updates for board moves and simple metadata.
- API: `/api/v1`, cookie JWT auth (`issues_session`, also `Authorization: Bearer`),
  `X-Request-ID` on every response, error envelope `{error:{code,message,request_id}}`.

## Ownership split (for parallel work)

| Area | Paths |
| --- | --- |
| Backend core | `backend/internal/{auth,workspace,team,project,issue,sprint}`, `backend/db` |
| Wiki/reports | `backend/internal/{wiki,report,search}` |
| Integrations/notifications | `backend/internal/{integration,notification,storage}` |
| Frontend | `web/**` |
| QA/release | `deploy/**`, `docs/**`, `scripts/**`, `.github/**`, `web/tests/e2e` |

Do not rewrite another area without coordination.
