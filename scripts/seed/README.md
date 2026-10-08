# scripts/seed

Helpers for loading demo data.

The canonical seed command is `api seed` (see `backend/internal/seed`). Use the
Makefile target or the deploy wrapper:

```bash
make seed                    # from the repo root
bash deploy/scripts/seed.sh  # seeds the running api container, or locally
```

Seeding creates the **Acme Software** workspace (slug `acme`), three teams, three
projects, sprints, ~40 issues, epics, labels, comments and wiki pages. It is
idempotent-ish: it refuses to run if the `acme` workspace already exists. Run
`make clean` to remove volumes and reseed from scratch.

Demo login: `ada@acme.test` / `password123`.

Add any additional one-off seeding scripts (e.g. importers) in this folder and
document them here.
