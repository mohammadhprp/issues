# End-to-end tests (Playwright)

Smoke flows for the Issues web app. Playwright is **not** a dependency of
`web/package.json` — run it ad hoc with `pnpm dlx`, so nothing is added to the
project's lockfile.

## Prerequisites

A running stack (web + API). The easiest path from the repo root:

```bash
cp .env.example .env && make docker-up && make seed
```

This starts the web app at http://localhost:3000 and the API at
http://localhost:8080 with the seeded `acme` workspace.

## Run

```bash
cd web

# First time only: install a browser for Playwright
pnpm dlx @playwright/test install chromium

# Run all smoke flows against a running stack
E2E_BASE_URL=http://localhost:3000 pnpm dlx @playwright/test test
```

Useful variants:

```bash
pnpm dlx @playwright/test test --ui            # interactive UI mode
pnpm dlx @playwright/test test login.spec.ts   # a single file
pnpm dlx @playwright/test show-report          # open the last HTML report
```

On Linux/CI you may need browser system deps:

```bash
pnpm dlx @playwright/test install --with-deps chromium
```

## Configuration

`web/playwright.config.ts` reads `E2E_BASE_URL` (default `http://localhost:3000`)
and points `testDir` at `web/tests/e2e`. It does **not** start a web server — the app
must already be running.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `E2E_BASE_URL` | `http://localhost:3000` | Web app base URL |
| `E2E_API_URL` | `http://localhost:8080` | API base URL (health probe) |
| `E2E_EMAIL` | `ada@acme.test` | Demo login email |
| `E2E_PASSWORD` | `password123` | Demo login password |
| `E2E_WORKSPACE` | `acme` | Workspace slug |
| `E2E_PROJECT` | `ENG` | Project key |

## Specs

| File | Flow |
| --- | --- |
| `login.spec.ts` | Login and register pages render |
| `auth-flow.spec.ts` | Register a new account, then log in with the demo user |
| `workspace-shell.spec.ts` | Workspace navigation shell loads |
| `board.spec.ts` | Project board page loads with status columns |
| `issue-drawer.spec.ts` | Issue drawer deep-link (`/issues/ENG-1`) loads |

## Resilience

Every spec runs a `requireApp()` health probe in `beforeEach`. If the web app or
API is unreachable, the test is **skipped** rather than failed, so
`pnpm dlx @playwright/test test` is safe to run even when the stack is down.
