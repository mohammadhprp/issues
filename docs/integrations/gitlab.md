# GitLab Integration

Link GitLab merge requests to Issues and optionally move linked issues through
configurable statuses. Supports GitLab.com and self-managed GitLab via a
configurable base URL.

- [1. How it works](#1-how-it-works)
- [2. GitLab setup](#2-gitlab-setup)
- [3. Connect GitLab to a workspace](#3-connect-gitlab-to-a-workspace)
- [4. Link projects to a Issues project](#4-link-projects-to-a-issues-project)
- [5. Webhook configuration](#5-webhook-configuration)
- [6. Linking syntax](#6-linking-syntax)
- [7. Status mapping / automation](#7-status-mapping--automation)
- [8. Troubleshooting](#8-troubleshooting)

---

## 1. How it works

1. A workspace admin configures the GitLab provider (OAuth app or an approved
   access token, depending on deployment).
2. The app discovers accessible projects.
3. The admin links a GitLab project to a Issues project.
4. GitLab sends **merge request** webhook events to the Go API.
5. The API validates the webhook token, persists the delivery, then matches merge
   requests to issues by issue key.
6. Linked merge requests appear inside the issue detail drawer.
7. MR state can move the linked issue through **configurable** mapped statuses.

GitLab webhooks are used instead of polling; payloads are persisted and processed
asynchronously by the worker.

## 2. GitLab setup

Choose **OAuth** (recommended) or **access token**.

### OAuth application

1. GitLab → **User/Group settings → Applications** (or Admin area for
   self-managed).
2. Name it, e.g. `Issues`.
3. **Redirect URI**:
   `http://localhost:8080/api/v1/integrations/gitlab/callback`
4. **Scopes**: `api` (or `read_api` plus webhook management if you want the app
   to register webhooks for you).
5. Save and copy the **Application ID** and **Secret**.

### Access token (alternative)

Create a project or personal access token with `api` scope and paste it into the
integration form. Use this when OAuth is not permitted by your deployment.

Add to `.env`:

```env
GITLAB_BASE_URL=https://gitlab.com
GITLAB_CLIENT_ID=your-application-id
GITLAB_CLIENT_SECRET=your-application-secret
GITLAB_WEBHOOK_SECRET=your-webhook-secret
```

For self-managed GitLab, set `GITLAB_BASE_URL` to your instance, e.g.
`https://gitlab.example.com`. Restart the API after changing these values.

## 3. Connect GitLab to a workspace

1. Sign in as a workspace admin.
2. Open **Workspace settings → Integrations**.
3. Click **Connect** on the GitLab card.
4. Authorize the OAuth app (or paste an access token when prompted).
5. GitLab redirects to `/api/v1/integrations/gitlab/callback`, which links the
   authorization to the workspace.

## 4. Link projects to a Issues project

1. In **Workspace settings → Integrations → GitLab**, open the connected
   provider.
2. Search the discovered projects and assign one to a Issues project.
3. The app stores repository metadata and begins accepting webhook events for it.

## 5. Webhook configuration

The webhook endpoint is:

```text
POST /api/v1/integrations/gitlab/webhook
```

Behavior:

- Validate the configured webhook token/signature (`GITLAB_WEBHOOK_SECRET`)
  before processing.
- Persist the delivery in `webhook_deliveries`.
- Deduplicate and process asynchronously and idempotently.
- Return `2xx` quickly after persisting; store errors and allow admin replay
  (`POST /api/v1/integrations/webhooks/:deliveryId/replay`).

To register the webhook manually in GitLab: **Project → Settings → Webhooks**,
URL `http://localhost:8080/api/v1/integrations/gitlab/webhook` (use a tunnel for
local dev), secret = `GITLAB_WEBHOOK_SECRET`, and subscribe to **Merge request
events**.

## 6. Linking syntax

The integration scans for an issue key of the form `PREFIX-NUMBER` (for example
`ENG-123`) in:

- the merge request **title**,
- the merge request **description**,
- the **source branch name**.

Example:

```text
ENG-123 add billing retry logic
```

`ENG-123` is recognized and the MR is linked to that issue. Multiple keys may be
mentioned; matching is case-insensitive and stored canonically.

## 7. Status mapping / automation

Configured per project under **Project settings → Integrations**:

| External MR state | Default target status |
| --- | --- |
| Draft | In Review |
| Open | In Review |
| Merged | Done |
| Closed (unmerged) | Leave unchanged (configurable) |

Mapping is configurable per state. Terminal (`done`) transitions set the issue's
completion timestamp. Automation runs in the worker, not inline in the webhook.

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Webhook returns `401` | Token mismatch | Set the GitLab webhook secret to exactly `GITLAB_WEBHOOK_SECRET`. |
| Webhook returns `404` | Wrong URL | URL must be `…/api/v1/integrations/gitlab/webhook`. |
| MR not linked | Key not in title/description/branch | Add `ENG-123` to the MR title, description or branch. |
| OAuth callback fails | Redirect URI mismatch | It must match `…/api/v1/integrations/gitlab/callback` exactly. |
| Self-managed not reachable | Wrong base URL | Set `GITLAB_BASE_URL` to your instance (no trailing slash). |
| Issue doesn't move | No mapping configured | Configure status mapping in project integration settings. |
| Token expired | Short-lived token | Reconnect or rotate the access token. |
| Duplicate processing | Missing delivery ID | Worker is idempotent per delivery; check `webhook_deliveries`. |

Inspect API logs (structured JSON) for `integration.webhook` entries and the
persisted delivery row (`signature_valid`, `processing_status`, `attempts`,
`error_message`).
