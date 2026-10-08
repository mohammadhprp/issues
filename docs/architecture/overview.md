# Architecture Overview

**Issues** is a self-hosted, Jira-style Agile project-management workspace. It is
deliberately a **modular monolith**: one Go binary, one PostgreSQL database, one
S3-compatible bucket, one Next.js frontend. There are no microservices, no
message broker and no Kubernetes requirement.

```text
Internet
   │
   ▼
nginx / Caddy (TLS, static routing)
   ├── /            → Next.js (web)
   └── /api/*       → Go API (api)
                       ├── PostgreSQL (durable state)
                       └── S3 / MinIO (files)
                       └── outbox worker (same binary)
```

## Backend

- **Go 1.27**, Chi router, `net/http`.
- **GORM** for data access over PostgreSQL, with **SQL migrations** as the
  schema source of truth (`backend/db/migrations/`). `AutoMigrate` is never used;
  the API applies pending migrations on startup.
- **Modular monolith**: each domain is a package under `backend/internal/<domain>/`
  with a consistent shape — `model`, `repository`, `service`, `handler`. Handlers
  are thin; business rules live in services; SQL lives in repositories.
- **Auth**: email/password with Argon2id hashing. A signed **JWT** is stored in
  an **HttpOnly, SameSite=Lax cookie** (`issues_session`), `Secure` in
  production. The token is opaque to the browser and validated on every request.
  RBAC is enforced in the backend (`internal/rbac`), never in the frontend.
- **Outbox + worker**: side effects (email, integration API calls, metric
  snapshots) are written to an `outbox_events` table **inside the same database
  transaction** as the domain mutation, then processed asynchronously by a worker
  running inside the same binary (`serve` starts it unless `WORKER_ENABLED=false`;
  `worker` runs it standalone). This keeps HTTP requests fast and avoids sending
  email or calling GitHub/GitLab inside a transaction.
- **Activity timeline**: important mutations write structured `activity_events`
  rows (`event_type`, `field`, `old_value`, `new_value`, `metadata`). The
  frontend renders localized templates — preformatted sentences are never stored.
- **Observability**: structured JSON logs with a per-request `X-Request-ID`,
  returned on every response. `GET /healthz` (liveness) and `GET /readyz`
  (readiness; checks DB and S3).

### Repository layout

```text
backend/
  cmd/api/            entrypoint (serve | worker | migrate | seed)
  internal/
    auth/ workspace/ team/ project/ issue/ sprint/ wiki/ report/
    notification/ integration/{github,gitlab}/ storage/ search/
    activity/ outbox/ platform/ rbac/ config/ server/ model/ db/
  db/migrations/      SQL schema (source of truth)
  db/queries/         sqlc-style query sources
  pkg/
```

## Database

- PostgreSQL 16. UUID primary keys. Foreign keys everywhere appropriate.
- Issue keys (`ENG-123`) are generated atomically with a
  `project_issue_counters` upsert — never `MAX(number) + 1`.
- Issue status categories (`backlog | todo | in_progress | review | done |
  canceled`) drive all reporting, not the human-readable status name.
- Board ordering uses a `position double precision` with midpoint insertion.
- See [domain-model.md](domain-model.md) for the full entity graph.

## Frontend

- **Next.js 16** (App Router), React 19, TypeScript, Tailwind, shadcn/Radix.
- **TanStack Query** for server state; URL owns filter/sort state; optimistic
  updates for board moves and metadata edits.
- Workspace-scoped routes under `/w/[workspaceSlug]`; issue detail is a
  right-side drawer that deep-links to `/…/issues/ENG-123`.
- See [ui-routes.md](ui-routes.md).

## File uploads (S3 presigned)

Binary attachments are never stored in PostgreSQL. Flow:

1. Frontend requests an upload URL: `POST /api/v1/storage/presign`.
2. Backend validates permission + file metadata, then returns a short-lived
   presigned **PUT** URL, a deterministic object key
   (`workspaces/{ws}/projects/{project}/issues/{issue}/{uuid}-{filename}`) and a
   `file_id`.
3. Browser uploads directly to S3/MinIO.
4. Frontend confirms with `POST /api/v1/storage/complete`; the backend stores
   file metadata.

Works with AWS S3, MinIO and other S3-compatible stores (`S3_FORCE_PATH_STYLE`
for MinIO).

## Integrations

GitHub and GitLab are first-class, provider-neutral integrations — not a pasted
URL field. See [github.md](../integrations/github.md) and
[gitlab.md](../integrations/gitlab.md).

- External code is modelled with provider-neutral tables:
  `code_integrations`, `external_repositories`, `external_code_items`,
  `external_code_events`, `issue_code_links`.
- Webhooks are **signature-verified**, **persisted** (`webhook_deliveries`) and
  processed **asynchronously** — the HTTP handler returns 2xx quickly.
- Pull requests / merge requests are linked to issues by parsing the issue key
  (`ENG-123`) from the title, body or source branch.
- Configurable status mapping moves the linked issue (e.g. open PR → In Review,
  merged PR → Done).

## Notifications

A `NotificationProvider` abstraction with in-app and SMTP providers. Delivery
happens through the outbox worker. Per-event in-app/email preferences are stored
per user; workspace SMTP secrets are encrypted at rest and never returned by the
API.

## Metrics

Velocity, sprint completion, cycle time, lead time and carry-over are defined
exactly in [metrics.md](metrics.md).
