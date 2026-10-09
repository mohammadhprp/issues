# Issues

A self-hosted, Agile project-management workspace for software teams.
Issues combines a dense, fast issue/board experience with sprints, backlog,
reports, a project wiki, GitHub/GitLab linking, notifications and S3 file
storage — all running from a single Docker Compose stack.

## Features

- **Issues** — epics, stories, tasks, bugs and subtasks with inline editing,
  comments, attachments, relationships and an activity timeline.
- **Board & backlog** — configurable status columns, drag & drop with optimistic
  updates, filters, bulk operations and a deep-linkable issue drawer.
- **Sprints (cycles)** — planning, start/complete lifecycle, burndown, scope
  change and carry-over handling.
- **Reports** — project, sprint, team and epic reports with explicit metric
  definitions (velocity, cycle time, lead time) and CSV export.
- **Wiki** — nested pages, a rich TipTap editor, attachments and PostgreSQL
  full-text search.
- **Integrations** — GitHub Apps and GitLab OAuth/token, signature-verified
  webhooks, PR/MR linking by issue key (`ENG-123`) and configurable status
  automation.
- **Notifications** — in-app and SMTP email through a provider abstraction, with
  per-event preferences.
- **Storage** — direct-to-S3/MinIO presigned uploads (AWS S3, MinIO, other
  S3-compatible stores).
- **Self-hosted** — Docker Compose deployment with migrations, seed data and
  health checks.

## Screenshots

<table>
  <tr>
    <td width="50%"><b>Board</b><br><img src="docs/screenshots/board.png" alt="Board"></td>
    <td width="50%"><b>Issue drawer</b><br><img src="docs/screenshots/issue-drawer.png" alt="Issue drawer"></td>
  </tr>
  <tr>
    <td width="50%"><b>Sprint report</b><br><img src="docs/screenshots/sprint-report.png" alt="Sprint report"></td>
    <td width="50%"><b>Wiki</b><br><img src="docs/screenshots/wiki.png" alt="Wiki"></td>
  </tr>
</table>

## Quick start

```bash
cp .env.example .env && make docker-up
```

Then seed demo data and sign in:

```bash
make seed
```

| URL | Service |
| --- | --- |
| http://localhost:3000 | Web app |
| http://localhost:8080 | Go API |
| http://localhost:8090 | nginx reverse proxy |
| http://localhost:9001 | MinIO console |

**Demo credentials** (after `make seed`): `ada@acme.test` / `password123`.

Stop with `make docker-down`; wipe volumes with `make clean`. See
[docs/development/setup.md](docs/development/setup.md) for the full walkthrough.

## Architecture

Issues is a **modular monolith**:

```text
Internet → nginx/Caddy → { / → Next.js, /api/* → Go API }
                                     ├── PostgreSQL
                                     └── S3 / MinIO
```

- **Backend** — Go 1.27, Chi, GORM over PostgreSQL, SQL migrations as the schema
  source of truth, an outbox + worker for async side effects, JWT session stored
  in an HttpOnly cookie, and backend-enforced RBAC.
- **Frontend** — Next.js 16 (App Router), React 19, TypeScript, Tailwind,
  shadcn/Radix, TanStack Query, TipTap and dnd-kit.
- **Deployment** — Docker Compose with dev and prod profiles.

Read more: [architecture overview](docs/architecture/overview.md) ·
[domain model](docs/architecture/domain-model.md) ·
[UI routes](docs/architecture/ui-routes.md) ·
[metrics](docs/architecture/metrics.md).

## Project layout

```text
backend/   Go API + worker (cmd/, internal/, db/migrations/, pkg/)
web/       Next.js frontend (app/, components/, features/, lib/, tests/)
deploy/    Docker Compose, Dockerfiles, nginx, scripts
docs/      Setup, architecture, API contract, integrations
scripts/   Helper folders for seed, dev and CI
```

## Documentation

- [Development setup](docs/development/setup.md) — requirements, env vars, run,
  Docker, MinIO, GitHub/GitLab, SMTP, tests.
- [Deployment images](docs/development/deployment.md) — published backend and web
  images, tagging and consuming them.
- [Architecture overview](docs/architecture/overview.md)
- [Domain model](docs/architecture/domain-model.md)
- [Metrics definitions](docs/architecture/metrics.md)
- [UI route map](docs/architecture/ui-routes.md)
- [API contract](docs/api/api-contract.md) · [OpenAPI spec](docs/api/openapi.yaml)
- [Backend conventions](docs/development/backend-conventions.md)
- [GitHub integration](docs/integrations/github.md) ·
  [GitLab integration](docs/integrations/gitlab.md)

## Development commands

```text
make dev          # alias for docker-up
make api          # run the Go API locally
make web          # run the Next.js dev server
make migrate      # apply migrations
make seed         # seed demo data
make test         # backend + frontend tests
make lint         # go vet + eslint
make docker-up    # full stack
make docker-down  # stop the stack
```

## End-to-end tests

Playwright smoke flows live in `web/tests/e2e/` and run against a running stack:

```bash
cd web
pnpm dlx @playwright/test install chromium
E2E_BASE_URL=http://localhost:3000 pnpm dlx @playwright/test test
```

See [web/tests/e2e/README.md](web/tests/e2e/README.md).

## License

See the repository for license details.
