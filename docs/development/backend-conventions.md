# Backend Conventions

Follow these when adding a domain package under `backend/internal/<domain>/`.

## Package layout

```
internal/<domain>/
    repository.go   # GORM data access; methods take ctx, return (value, error)
    service.go      # business rules; validates; owns transactions
    handler.go      # thin HTTP handlers: decode → service → respond
    <domain>_test.go
```

## Constructors

Every domain exposes:

```go
func NewRepository(db *gorm.DB) *Repository
func NewService(repo *Repository, /* deps */ ...) *Service
func NewHandler(svc *Service, checker *rbac.Checker) *Handler
func (h *Handler) Routes(r chi.Router)   // registers routes relative to a base path
```

`Routes` is mounted by `cmd/api/domains.go`. Do **not** edit `cmd/api/*`, `internal/server/*`,
`internal/model/*`, `internal/db/*`, or `go.mod`.

## Models

Use the shared GORM models in `internal/model`. They map to the schema in
`db/migrations/0001_init.sql` (migrations are the schema source of truth; never AutoMigrate).
IDs are UUID strings — generate with `ids.New()`. Embed `model.Base` for id + timestamps.

## Responses

Use `httpx.JSON(w, status, body)`, `httpx.NoContent(w)`, `httpx.Error(w, r, err)`.
Errors are typed with `apperr` (`apperr.NotFound`, `apperr.Invalid`, `apperr.Conflict`,
`apperr.Forbidden`, `apperr.Unauthorized`). Unknown errors become 500 automatically.

Lists use cursor pagination or `{"data": [...]}`. Follow `docs/api/api-contract.md` exactly.

## Auth & permissions

The router already applies `auth.RequireAuth`, so handlers get the user via
`auth.UserID(r.Context())`. Authorize with `h.checker` (`rbac.Checker`):

```go
if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil { ... }
if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context()), rbac.ProjectManager); err != nil { ... }
```

**Backend owns truth.** Never trust IDs from the client without checking membership.

## Transactions, activity, outbox

Wrap multi-row mutations in `db.Tx`. Record an activity event with
`activity.Recorder` and enqueue side effects with `outbox.EnqueueTx` **inside the same
transaction**:

```go
err := s.db.Transaction(func(tx *gorm.DB) error {
    if err := tx.Create(&issue).Error; err != nil { return err }
    if err := s.activity.Record(ctx, tx, activity.Event{...}); err != nil { return err }
    return outbox.EnqueueTx(ctx, tx, outbox.Event{EventType: outbox.EventNotificationRequested, ...})
})
```

## Issue numbering

Never use `MAX(number)+1`. Use the atomic counter:

```sql
INSERT INTO project_issue_counters (project_id, last_number) VALUES ($1, 1)
ON CONFLICT (project_id) DO UPDATE SET last_number = project_issue_counters.last_number + 1
RETURNING last_number
```

## Queries

Prefer GORM. Use `Raw(...).Scan(&rows)` for aggregate/report queries. Avoid N+1: batch
related lookups with `WHERE id = ANY(?)` and assemble maps in Go. Board/list endpoints must
not select `description`.

## Tests

Unit-test pure logic (parsers, key generation, permission rules, metric math). Keep tests
deterministic and free of external services.
