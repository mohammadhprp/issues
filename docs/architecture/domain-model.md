# Domain Model

This document is the canonical reference for the data model. **Backend owns truth.**
All tables live in a single PostgreSQL database. IDs are UUIDs (`gen_random_uuid()`).

## Hierarchy

```
User
 └─ WorkspaceMember (role: owner|admin|member)
Workspace
 ├─ WorkspaceInvite
 ├─ Team            ── TeamMember
 ├─ Project         ── ProjectMember (role: admin|manager|product_owner|member)
 │    ├─ ProjectStatus   (workflow columns, category drives reporting)
 │    ├─ ProjectLabel
 │    ├─ Issue           ── IssueLabel, IssueAssignee, IssueWatcher, IssueLink,
 │    │                    IssueComment, IssueAttachment, IssueCodeLink
 │    ├─ Sprint          ── SprintIssue, SprintMetricSnapshot
 │    └─ WikiPage        (project wiki; workspace wiki has project_id = null)
 ├─ CodeIntegration  ── ExternalRepository ── ExternalCodeItem ── ExternalCodeEvent
 ├─ File
 ├─ Notification / NotificationPreference / NotificationDelivery
 ├─ ActivityEvent
 ├─ WebhookDelivery
 └─ OutboxEvent / Job
```

## Issue

`issues.type` is one of `epic | story | task | bug | subtask`.
`issues.priority` is one of `urgent | high | medium | low | none`.
Story points are `numeric(6,2)`. Board ordering uses `position double precision`
with midpoint insertion (`(prev + next) / 2`).

Issue keys are generated **atomically** via `project_issue_counters`:

```sql
INSERT INTO project_issue_counters (project_id, last_number) VALUES ($1, 1)
ON CONFLICT (project_id) DO UPDATE SET last_number = project_issue_counters.last_number + 1
RETURNING last_number;
```

Never use `MAX(number) + 1`.

## Status categories

`backlog | todo | in_progress | review | done | canceled`.

Reporting logic keys off **category**, never the human-readable name.
Default statuses: Backlog, Todo, In Progress, In Review, Done.

## Sprint (UI term) / Cycle (internal)

`status`: `planned | active | completed`. Only one `active` sprint per project.
Sprint completion moves unfinished (non-terminal) issues to a chosen destination:
`backlog | next_sprint | sprint:<id>`.

## Issue relationships (`issue_links.relation`)

`blocks | blocked_by | relates_to | duplicates | duplicated_by | parent | child`.

## External code activity (provider neutral)

```
code_integrations(provider, status, install_id, config)
external_repositories(provider, external_id, full_name, default_branch, project_id)
external_code_items(provider, repository_id, external_id, number, kind, state,
                    is_draft, title, url, author_name, author_avatar,
                    source_branch, base_branch, opened_at, updated_at,
                    merged_at, closed_at, raw_payload)
issue_code_links(issue_id, external_code_item_id)
```

`kind`: `pull_request | merge_request`. `state`: `draft | open | merged | closed`.
Identity is unique per `(provider, repository_id, external_id)`.

## Metrics definitions

See `docs/metrics.md`. Summary:

- **Velocity** = sum of completed story points per completed sprint (canceled excluded).
- **Sprint completion** = `completed_points / committed_points * 100` (0 when committed = 0).
- **Cycle time** = first transition into `in_progress` → first transition into `done`; null otherwise.
- **Lead time** = `issues.created_at` → `issues.completed_at`.
- **Carry over** = issue was in a sprint but not terminal when that sprint completed.

## Activity / outbox

Every important mutation writes an `activity_events` row with **structured fields**
(`event_type`, `field`, `old_value`, `new_value`, `metadata`) in the same transaction.
The frontend renders localized templates — never store a preformatted sentence.

Side effects (email, integration API calls, snapshots) are enqueued in `outbox_events`
and processed asynchronously by the worker. Nothing expensive runs inside a DB transaction
or inside a webhook HTTP response.
