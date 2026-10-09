# Development Setup

This guide gets the **Issues** app running locally, either with Docker Compose
(recommended) or directly from source.

- [1. Requirements](#1-requirements)
- [2. Quick start (Docker Compose)](#2-quick-start-docker-compose)
- [3. Local setup (no Docker for app code)](#3-local-setup-no-docker-for-app-code)
- [4. Environment variables](#4-environment-variables)
- [5. Database migrations](#5-database-migrations)
- [6. Seed data](#6-seed-data)
- [7. Run the API](#7-run-the-api)
- [8. Run the web app](#8-run-the-web-app)
- [9. MinIO / object storage](#9-minio--object-storage)
- [10. GitHub setup (personal access token)](#10-github-setup-personal-access-token)
- [11. GitLab setup](#11-gitlab-setup)
- [12. SMTP setup](#12-smtp-setup)
- [13. Running tests](#13-running-tests)

---

## 1. Requirements

| Tool | Version | Notes |
| --- | --- | --- |
| Go | 1.27.x | backend (`backend/go.mod` declares `go 1.27`) |
| Node.js | 24.x | frontend (matches `deploy/docker/web/Dockerfile`) |
| pnpm | 10+ | via `corepack enable` |
| PostgreSQL | 16 | or use the Compose service |
| Docker + Compose | v2+ | optional, but the easiest path |
| MinIO / S3 | any | optional; Compose provides MinIO |

The app is a modular monolith: one Go binary (API + worker), one Next.js app,
one PostgreSQL database and one S3-compatible bucket. No Redis, no
microservices, no Kubernetes.

---

## 2. Quick start (Docker Compose)

From the repository root:

```bash
cp .env.example .env
make docker-up          # builds images, starts the stack, waits for /healthz
```

Then run the seed once to get demo data:

```bash
make seed               # or: bash deploy/scripts/seed.sh
```

Open:

| URL | Service |
| --- | --- |
| http://localhost:3000 | Next.js web app |
| http://localhost:8080 | Go API |
| http://localhost:8090 | nginx reverse proxy (routes `/` → web, `/api/*` → API) |
| http://localhost:9001 | MinIO console |

Demo login after seeding: **ada@acme.test / password123**.

Stop with `make docker-down`; remove containers and volumes with `make clean`.

Useful Compose files:

- `deploy/compose/docker-compose.yml` — base stack (dev-ish defaults).
- `deploy/compose/docker-compose.dev.yml` — development profile with bind
  mounts, hot reload for the web app and Compose watch rebuilds for the API.
- `deploy/compose/docker-compose.prod.yml` — production profile (no host DB/MinIO
  ports, restart policies, resource limits, optional Caddy).

```bash
# Development profile
docker compose -f deploy/compose/docker-compose.dev.yml --env-file .env up -d --build

# Production profile
docker compose -f deploy/compose/docker-compose.prod.yml --env-file .env up -d --build
```

---

## 3. Local setup (no Docker for app code)

You still need PostgreSQL (and MinIO if you want attachments) reachable.

```bash
# 1. Start just the infrastructure with Compose
docker compose -f deploy/compose/docker-compose.yml --env-file .env up -d postgres minio minio-init

# 2. Install frontend dependencies
cd web && corepack enable && pnpm install --frozen-lockfile

# 3. Backend deps are fetched by Go automatically
cd ../backend && go mod download
```

Then follow sections 4–8 below. `make` targets wrap the common commands:

```text
make dev          # alias for docker-up
make api          # run the Go API locally
make worker       # run the background worker locally
make web          # install + run the Next.js dev server
make migrate      # apply migrations
make seed         # seed demo data
make test         # backend + frontend tests
make lint         # go vet + eslint
make fmt          # gofmt
make docker-up    # full stack
make docker-down
make docker-logs
make docker-build
make clean
```

---

## 4. Environment variables

Copy `.env.example` to `.env` and adjust. The backend reads these via
`backend/internal/config/config.go`; the frontend only needs
`NEXT_PUBLIC_API_URL`.

### Application

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_ENV` | `development` | `production` enables secure cookies and JSON logs |
| `APP_URL` | `http://localhost:3000` | Public web URL (used in links/emails) |
| `API_URL` | `http://localhost:8080` | Public API URL |
| `PORT` | `8080` | API listen port |
| `LOG_LEVEL` | `debug` | `debug` / `info` / `warn` / `error` |
| `WORKER_ENABLED` | `true` | Run the outbox worker inside `serve` |

### Database

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://issues:issues@localhost:5432/issues?sslmode=disable` | PostgreSQL DSN |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `issues` | Used by the Compose `postgres` service |
| `POSTGRES_PORT` | `5432` | Host port for Postgres |
| `GORM_DEBUG` | unset | Set `true` for verbose SQL logging |

### Auth

| Variable | Default | Purpose |
| --- | --- | --- |
| `JWT_SECRET` | insecure dev value | **Change in production** (`openssl rand -hex 32`) |
| `JWT_TTL` | `720h` | JWT lifetime |
| `SESSION_COOKIE_NAME` | `issues_session` | HttpOnly cookie name |
| `SESSION_TTL` | `720h` | Session lifetime |
| `ENCRYPTION_KEY` | insecure dev value | 32-byte key for encrypting SMTP/OAuth secrets at rest |

### Platform / super admin

| Variable | Default | Purpose |
| --- | --- | --- |
| `SUPER_ADMIN_EMAILS` | unset | Comma-separated emails granted super-admin (god mode) access. Applied on startup; removing an email does **not** demote the account (change it from the admin console instead). |
| `ALLOW_REGISTRATION` | `true` | Initial value of the "allow new user registration" switch. |
| `ALLOW_WORKSPACE_CREATION` | `true` | Initial value of the "allow users to create workspaces" switch. Super admins may always create workspaces. |

The last two are only **defaults**: once a super admin changes a switch in the
admin console (`/admin` → Settings) the stored value wins over the environment.
A super admin can toggle both switches, search users and workspaces, activate or
deactivate accounts, grant/revoke admin access, and delete workspaces.

### Object storage

| Variable | Default | Purpose |
| --- | --- | --- |
| `S3_ENDPOINT` | `http://localhost:9000` | S3/MinIO endpoint (`http://minio:9000` in Compose) |
| `S3_REGION` | `us-east-1` | Region |
| `S3_BUCKET` | `issues` | Bucket name |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | `minioadmin` | Credentials |
| `S3_FORCE_PATH_STYLE` | `true` | Required for MinIO |

### SMTP / integrations

See `.env.example` for `SMTP_*`, `GITHUB_APP_*`, `GITLAB_*`. All are optional;
integrations can also be configured per workspace in the UI.

---

## 5. Database migrations

Migrations are SQL files in `backend/db/migrations/` and are the schema source
of truth (the app never uses GORM `AutoMigrate`). The API applies pending
migrations on startup, so `serve` is enough. To run them explicitly:

```bash
make migrate
# or inside the running container:
bash deploy/scripts/migrate.sh
```

---

## 6. Seed data

The seed command is idempotent-ish: it refuses to run if the `acme` workspace
already exists. It creates the **Acme Software** workspace, three teams, three
projects (Engineering `ENG`, Platform `PLT`, Mobile `MOB`), default statuses,
five sprints, ~40 issues, epics, labels, comments and wiki pages.

```bash
make seed
# or: bash deploy/scripts/seed.sh
```

Login as any seeded user with password `password123`:

| Email | Name |
| --- | --- |
| ada@acme.test | Ada Lovelace |
| grace@acme.test | Grace Hopper |
| alan@acme.test | Alan Turing |
| katherine@acme.test | Katherine Johnson |
| linus@acme.test | Linus Torvalds |

To reseed from scratch: `make clean` (removes volumes) then `make docker-up && make seed`.

---

## 7. Run the API

```bash
cd backend
go run ./cmd/api serve     # HTTP API + embedded worker
go run ./cmd/api worker    # worker only (set WORKER_ENABLED=false on serve)
go run ./cmd/api migrate   # apply migrations and exit
go run ./cmd/api seed      # seed demo data and exit
```

Health endpoints: `GET /healthz` (process alive) and `GET /readyz` (checks DB/S3).

---

## 8. Run the web app

```bash
cd web
pnpm install
pnpm dev                   # http://localhost:3000
```

Point it at the API with `NEXT_PUBLIC_API_URL` (default `http://localhost:8080`).
Set `APP_ENV=production` and `NEXT_PUBLIC_API_URL` when building for production.

---

## 9. MinIO / object storage

Compose starts MinIO and a one-shot `minio-init` job that creates the bucket and
sets anonymous download (fine for local dev). Console: http://localhost:9001
(user/password from `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD`, default
`minioadmin` / `minioadmin`).

Uploads use a presigned-PUT flow: the browser asks the API for a URL, uploads
directly to S3/MinIO, then confirms. To point at AWS S3 instead, set
`S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` and `S3_FORCE_PATH_STYLE=false`.

> **Restricted networks.** If Docker Hub is unreachable or rate-limited, point
> the build at a mirror and override the service images in `.env`:
> ```bash
> DOCKER_REGISTRY=docker.m.daocloud.io
> POSTGRES_IMAGE=docker.m.daocloud.io/library/postgres:16-alpine
> NGINX_IMAGE=docker.m.daocloud.io/library/nginx:1.27-alpine
> NODE_IMAGE=docker.m.daocloud.io/library/node:24-alpine
> MINIO_IMAGE=docker.m.daocloud.io/bitnamilegacy/minio:latest
> MINIO_CLIENT_IMAGE=docker.m.daocloud.io/bitnamilegacy/minio-client:latest
> ```
> The Dockerfiles take the base image registry from the `REGISTRY` build arg,
> and Compose passes `DOCKER_REGISTRY` to it.
>
> **MinIO images.** Compose defaults to the Bitnami legacy MinIO images
> (`bitnamilegacy/minio`, `bitnamilegacy/minio-client`), which pull reliably in
> restricted networks. Swap back to the upstream images where available:
> ```bash
> MINIO_IMAGE=minio/minio:latest
> MINIO_CLIENT_IMAGE=minio/mc:latest
> ```
> If object storage is unreachable or `S3_ENDPOINT` is unset, upload endpoints
> return `storage_not_configured` and the UI shows an inline notice instead of
> failing silently — the rest of the app is unaffected.

---

## 10. GitHub setup (personal access token)

Full walkthrough: [docs/integrations/github.md](../integrations/github.md).
Summary:

1. Create a fine-grained personal access token with **Metadata: Read** and
   **Webhooks: Read and write** (or a classic token with `repo` and `admin:repo_hook`).
2. Set `GITHUB_WEBHOOK_SECRET` in `.env` to any random string, and `API_URL` to the
   public API origin (e.g. a tunnel URL from `ngrok http 8080`).
3. Restart the API, then connect GitHub from **Workspace settings → Integrations**
   by pasting the token.

Linking a repository registers the pull request webhook through the GitHub API, so
the token needs admin access to that repository.

---

## 11. GitLab setup

Full walkthrough: [docs/integrations/gitlab.md](../integrations/gitlab.md).
Summary:

1. Create an OAuth application (or a project/personal access token) in GitLab.
2. Redirect URI: `http://localhost:8080/api/v1/integrations/gitlab/callback`.
3. Set `GITLAB_BASE_URL` (`https://gitlab.com` or your self-managed URL),
   `GITLAB_CLIENT_ID`, `GITLAB_CLIENT_SECRET`, `GITLAB_WEBHOOK_SECRET`.
4. Restart the API and connect from **Workspace settings → Integrations**.
5. Register the project webhook pointing at
   `http://localhost:8080/api/v1/integrations/gitlab/webhook`, subscribing to
   **Merge request** events.

---

## 12. SMTP setup

Email is optional and can be configured globally via `.env` (`SMTP_HOST`,
`SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`,
`SMTP_FROM_NAME`) or per workspace in **Workspace settings → SMTP** (admin only).
The UI has a **Send test email** button. Secrets are encrypted with
`ENCRYPTION_KEY` and are never returned by the API after saving.

For local testing, run a catcher such as MailHog or Mailpit and set
`SMTP_HOST=localhost`, `SMTP_PORT=1025`.

---

## 13. Running tests

Backend (unit + integration logic):

```bash
cd backend
go test ./...
go vet ./...
```

Frontend (Vitest):

```bash
cd web
pnpm test          # vitest run
pnpm typecheck     # tsc --noEmit
pnpm lint          # eslint
```

End-to-end (Playwright, optional, needs a running stack):

```bash
cd web
pnpm dlx @playwright/test install chromium
E2E_BASE_URL=http://localhost:3000 pnpm dlx @playwright/test test
```

See [web/tests/e2e/README.md](../../web/tests/e2e/README.md). CI runs backend, frontend and
Docker image builds — see [.github/workflows/ci.yml](../../.github/workflows/ci.yml).
