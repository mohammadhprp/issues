# GitHub Integration

Link GitHub pull requests to Issues and optionally move linked issues through
configurable statuses.

- [1. How it works](#1-how-it-works)
- [2. GitHub App setup](#2-github-app-setup)
- [3. Connect the app to a workspace](#3-connect-the-app-to-a-workspace)
- [4. Link repositories to a project](#4-link-repositories-to-a-project)
- [5. Webhook configuration](#5-webhook-configuration)
- [6. Linking syntax](#6-linking-syntax)
- [7. Status mapping / automation](#7-status-mapping--automation)
- [8. Troubleshooting](#8-troubleshooting)

---

## 1. How it works

1. A workspace admin configures a **GitHub App**.
2. The app installation is linked to the workspace.
3. The admin selects repositories and links them to a Issues project.
4. GitHub sends **pull request** webhook events to the Go API.
5. The API verifies the signature, persists the delivery, then matches pull
   requests to issues by issue key.
6. Linked pull requests appear inside the issue detail drawer.
7. PR state can move the linked issue through **configurable** mapped statuses.

The API never polls GitHub for normal synchronization; it uses webhooks. Nothing
expensive runs inside the webhook HTTP response — the payload is persisted and
processed asynchronously by the worker.

## 2. GitHub App setup

Create a GitHub App (organization or personal):

1. GitHub → **Settings → Developer settings → GitHub Apps → New GitHub App**.
2. **Homepage URL**: `http://localhost:3000` (or your public URL).
3. **Callback URL**:
   `http://localhost:8080/api/v1/integrations/github/callback`
4. **Webhook URL**:
   `http://localhost:8080/api/v1/integrations/github/webhook`
   (use a tunnel such as `ngrok http 8080` so GitHub can reach your machine).
5. **Webhook secret**: generate a random string and keep it for `.env`.
6. **Repository permissions**:
   - Pull requests: **Read-only**
   - Metadata: **Read-only**
   - Contents: **Read-only**
7. **Subscribe to events**: **Pull request**.
8. Create the app, then **Generate a private key** (downloads a `.pem`).

Add to `.env`:

```env
GITHUB_APP_ID=123456
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
GITHUB_APP_WEBHOOK_SECRET=your-webhook-secret
GITHUB_APP_CLIENT_ID=Iv1.xxxxxxxx
GITHUB_APP_CLIENT_SECRET=your-client-secret
```

> The private key may be stored with literal `\n` escapes; the API normalizes
> them. Never commit `.env` or the `.pem` file.

Restart the API after changing these values.

## 3. Connect the app to a workspace

1. Sign in as a workspace admin.
2. Open **Workspace settings → Integrations**.
3. Click **Connect** on the GitHub card.
4. Install the GitHub App on the desired account/organization and choose which
   repositories it can access.
5. GitHub redirects to `/api/v1/integrations/github/callback`, which links the
   installation to the workspace.

The integrations list (`GET /api/v1/workspaces/:workspaceId/integrations`) shows
the connected state.

## 4. Link repositories to a project

1. In **Workspace settings → Integrations → GitHub**, open the connected app.
2. Pick a repository and assign it to a Issues project.
3. The app stores repository metadata (`external_repositories`) and starts
   accepting webhook events for it.

## 5. Webhook configuration

The webhook endpoint is:

```text
POST /api/v1/integrations/github/webhook
```

Behavior:

- Verify the `X-Hub-Signature-256` HMAC using `GITHUB_APP_WEBHOOK_SECRET`
  **before** processing.
- Persist the delivery in `webhook_deliveries` (provider, external delivery ID,
  event type, signature validity, payload).
- Deduplicate by delivery ID where available.
- Return `2xx` quickly after persisting; process asynchronously and idempotently.
- Store errors and allow an admin to replay a delivery later
  (`POST /api/v1/integrations/webhooks/:deliveryId/replay`).

Admins can see webhook health in the UI (connected, last event, last successful
event, last error) via
`GET /api/v1/workspaces/:workspaceId/integrations/:integrationId/webhooks`.

## 6. Linking syntax

The integration scans for an issue key of the form `PREFIX-NUMBER` (for example
`ENG-123`) in:

- the pull request **title**,
- the pull request **body**,
- the **source branch name**.

Example:

```text
ENG-123 add billing retry logic
```

`ENG-123` is recognized and the PR is linked to that issue. A PR may link to
multiple issues by mentioning multiple keys. Keys are matched
case-insensitively but stored canonically.

## 7. Status mapping / automation

Configured per project under **Project settings → Integrations**:

| External PR state | Default target status |
| --- | --- |
| Draft | In Review |
| Open | In Review |
| Merged | Done |
| Closed (unmerged) | Leave unchanged (configurable) |

Mapping is configurable: choose any project status for each state. Moving to a
terminal (`done`) status sets the issue's completion timestamp; moving out clears
it. Automation events are processed by the worker, never inline in the webhook.

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Webhook returns `401` | Signature mismatch | Ensure `GITHUB_APP_WEBHOOK_SECRET` matches the App's webhook secret exactly; no trailing whitespace. |
| Webhook returns `404` | Wrong URL | URL must be `…/api/v1/integrations/github/webhook`. |
| PR not linked | Key not in title/body/branch | Add `ENG-123` to the PR title, body or branch. |
| PR linked to wrong issue | Key prefix collision | Ensure project keys are unique within the workspace and don't overlap. |
| Issue doesn't move | No mapping configured | Configure status mapping in project integration settings. |
| Callback fails / open redirect | `APP_URL` mismatch | Set `APP_URL` to the exact public web origin. |
| "App not installed" | Installation not linked | Re-run **Connect** and grant the App repo access. |
| Private key error on boot | Escaped newlines | Wrap the key in quotes with `\n` escapes, or use a mounted file. |
| Duplicate processing | Missing delivery ID | The worker is idempotent per delivery ID; check `webhook_deliveries`. |

Check API logs (structured JSON) for `integration.webhook` entries, and inspect
the persisted delivery row for `signature_valid`, `processing_status`,
`attempts` and `error_message`.
