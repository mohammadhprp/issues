# scripts/dev

Helpers for local development workflows.

Most day-to-day commands live in the root `Makefile`:

```bash
make api       # run the Go API locally (go run ./cmd/api serve)
make worker    # run the background worker locally
make web       # run the Next.js dev server
make migrate   # apply database migrations
make seed      # seed demo data
make test      # backend + frontend tests
```

Prefer the Compose dev profile for a full local stack with hot reload:

```bash
docker compose -f deploy/compose/docker-compose.dev.yml --env-file .env up -d --build
```

Put any ad-hoc developer scripts (log tailers, DB reset helpers, fixtures) here
and document them below.
