# Tests

All unit tests for the Issues backend live in this directory, one subdirectory
per source package:

```
tests/
├── config/        # internal/config
├── db/            # internal/db
├── integration/   # internal/integration
├── integrationdb/ # DB-backed end-to-end flows (skipped without TEST_DATABASE_URL)
├── issue/         # internal/issue
├── notification/  # internal/notification
├── project/       # internal/project
├── report/        # internal/report
├── search/        # internal/search
├── sprint/        # internal/sprint
├── storage/       # internal/storage
├── team/          # internal/team
└── wiki/          # internal/wiki
```

Tests are declared as **external test packages** (`package <domain>_test`) and
exercise the package's exported API only. Keeping them out of the source tree
keeps the production packages free of test-only dependencies and makes it
explicit which symbols are part of a package's public surface.

## Running

From the `backend/` directory:

```sh
go test ./tests/...          # run everything
go test ./tests/issue/...    # run a single package
go test -cover ./tests/...   # with coverage
go test -run TestParseSort ./tests/issue/   # a single test
```

The full verification gate is:

```sh
go build ./... && go vet ./... && go test ./tests/...
```

## Conventions

- Use `github.com/stretchr/testify` (`assert` / `require`) for assertions.
- Keep one directory per source package, named after the package.
- If a test needs an internal helper, export the helper in its owning package
  with a short doc comment rather than duplicating logic here.
