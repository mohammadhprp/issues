# Agile Project Management Platform — Master Build Specification

## Working name

**Issues**

The name is temporary. The product is a self-hosted, Jira-style Agile project-management workspace with a clean, modern interface inspired by the *information density, navigation model, and interaction patterns* of Plane — but it must not be a pixel-for-pixel clone or reuse Plane branding/assets.

## 1. Product vision

Build a focused project-management product for software teams that combines:

- Jira-style Agile workflows
- Projects and teams
- Backlog and sprints/cycles
- Issues, epics, stories, tasks, bugs and subtasks
- Scrum/Kanban boards
- Project and sprint reporting for PMs and POs
- A proper project wiki/documentation section
- GitHub and GitLab integrations
- In-app notifications and SMTP email notifications
- S3-compatible file storage
- Self-hosted deployment with Docker Compose

The application should feel fast, dense, keyboard-friendly and professional. The UI is a first-class feature, not something to polish after the backend works.

## 2. Core principle

The weekend MVP should feel like a real product rather than a CRUD demo.

Prioritize these qualities in order:

1. Excellent everyday issue/board experience
2. Fast navigation and editing
3. Correct Agile/sprint behavior
4. Useful PM/PO reports
5. Useful GitHub/GitLab linkage
6. Wiki/documentation
7. Notifications
8. Administration and extensibility

Do not build a giant enterprise platform during the first weekend.

## 3. Explicit non-goals for the weekend MVP

Do NOT implement these in the first weekend unless all P0 requirements are already working:

- Billing/subscriptions
- Multi-region deployment
- Microservices
- Kubernetes manifests beyond an optional later example
- Mobile applications
- Time tracking
- Resource/capacity planning
- Budget/accounting
- Advanced portfolio management
- Custom workflow automation builder
- AI features
- Slack/Discord/Teams integrations
- Full bidirectional GitHub/GitLab issue synchronization
- SSO/SAML/SCIM
- Marketplace/plugins
- Advanced custom fields
- Complicated approval workflows

Design the architecture so these can be added later, but do not let them slow down the MVP.

---

# 4. Target users

## Workspace Owner / Admin

Creates the workspace, manages members, teams, integrations, SMTP and project access.

## Product Owner (PO)

Owns product/project priorities, backlog, epics, sprint goals and reports.

## Project Manager (PM)

Owns execution, sprint planning, project health, reports, board configuration and delivery tracking.

## Developer / Member

Works on issues, updates status, estimates work, comments, attaches files, links branches and pull/merge requests.

## Guest (later / optional)

Read-only project/wiki access.

---

# 5. Product information architecture

Use a workspace-first navigation model.

## Global sidebar

Top:

- Workspace switcher
- Quick create button
- Search
- Command menu

Main navigation:

- Home
- My Work
- Inbox
- Teams
- Projects
- Reports
- Wiki

Bottom:

- Settings
- Help
- User profile

Then a collapsible Projects section showing favorite/recent projects.

## Project navigation

When a project is selected, show a project-local navigation rail/header:

- Overview
- Backlog
- Board
- Sprints
- Issues
- Epics
- Wiki
- Reports
- Settings

The exact visible tabs can be condensed on smaller screens, but desktop navigation should remain dense and discoverable.

---

# 6. UI direction

## Product aesthetic

The visual target is:

- Clean
- Dense but not cramped
- Neutral background
- Subtle borders
- Small radius, not oversized rounded cards
- Strong typography hierarchy
- Compact metadata
- Excellent empty states
- Minimal visual noise
- Fast transitions
- Responsive sidebars
- Lots of information visible without scrolling

Take inspiration from Plane's current project-management information architecture and UI density: workspace sidebar, project-local navigation, list/board switching, compact issue cards and cycle-focused analytics. Plane currently organizes projects around work items, cycles, modules, views and pages, and its analytics provides project/cycle/work-item reporting. Use those principles rather than copying the product literally.

## Avoid

- Huge dashboard cards with wasted whitespace
- Excessive gradients
- Giant rounded buttons
- Generic Bootstrap-looking tables
- Rainbow colors everywhere
- Modal-heavy workflows
- Navigation hidden behind too many clicks
- Full-page reloads

## Design system

Frontend should use:

- Next.js 16.x
- React 19.x
- TypeScript
- Tailwind CSS
- shadcn/ui + Radix primitives
- Lucide icons
- TanStack Query
- TanStack Table where appropriate
- TanStack Virtual for long lists
- React Hook Form + Zod
- TipTap for rich text/wiki content
- dnd-kit for board interactions
- Recharts for reports

Create a reusable design system in `/web/components/ui` and domain components in `/web/components/*`.

Do not scatter one-off styles across pages.

---

# 7. Frontend screen specification

## 7.1 Login

Clean centered auth layout.

Fields:

- Email
- Password
- Remember me

Actions:

- Sign in
- Create account
- Forgot password

Optional OAuth provider buttons can be added later.

---

## 7.2 Workspace Home

Show:

- My open issues
- Issues due soon
- Active sprint summary
- Recently updated projects
- Recent activity
- Notifications summary

Keep this dashboard useful but compact.

---

## 7.3 My Work

Views:

- Assigned to me
- Created by me
- Watching/subscribed
- Recently updated

Filters:

- Project
- Status
- Priority
- Sprint
- Type
- Due date

Provide list/table view and optional compact board view.

---

## 7.4 Project Overview

Header:

- Project icon
- Project name
- Key / identifier
- Description
- Project lead
- PO
- PM
- Member avatars
- Project status

Primary summary:

- Active sprint
- Sprint progress
- Open issues
- Overdue issues
- Story points completed
- Recent activity

Bottom:

- Upcoming sprint
- Recent issues
- Project milestones / epics
- Small project health chart

---

# 8. Issue model and UX

An issue is the central object of the system.

## Issue types

P0:

- Epic
- Story
- Task
- Bug
- Subtask

Optional later:

- Spike
- Incident
- Improvement

## Required issue fields

- ID / key, e.g. `ENG-123`
- Title
- Description
- Type
- Status
- Priority
- Assignee
- Reporter
- Project
- Sprint/cycle
- Epic/parent
- Story points
- Due date
- Labels
- Created at
- Updated at

## Optional fields

- Start date
- Estimate
- Environment
- Components
- External links

## Relationships

Support:

- Blocks
- Is blocked by
- Relates to
- Duplicates
- Is duplicated by
- Parent / child

## Issue key generation

Each project has a short unique key such as `ENG`.

Issue numbers increment per project:

`ENG-1`, `ENG-2`, `ENG-3` ...

Use a safe database sequence strategy. Never derive the next number by `MAX(number) + 1`.

## Issue detail experience

Desktop:

Use a right-side drawer or modal-sheet style detail panel over the current list/board, preserving the underlying context.

The issue detail should include:

Header:

- Issue key
- Type icon
- Status
- Priority
- More menu
- Share/copy-link

Main:

- Title inline edit
- Rich text description
- Attachments
- Subtasks
- Linked issues
- Comments
- Activity timeline

Side metadata:

- Assignee
- Reporter
- Sprint
- Epic
- Story points
- Due date
- Labels
- Project

Integration block:

- GitHub pull requests
- GitLab merge requests
- Related commits

Every editable field should support inline editing.

Comments should support:

- Mentions
- Markdown or rich text
- Attachments
- Editing/deleting own comment

---

# 9. Backlog

Project backlog is the canonical queue of work outside active/completed sprints.

Requirements:

- Sortable issue list
- Drag issues into sprint
- Search
- Filters
- Group by epic
- Bulk select
- Bulk move
- Bulk assign
- Bulk label
- Bulk sprint assignment
- Quick create inline

Suggested groups:

- Epics
- Unscheduled backlog
- Future sprints
- Active sprint

---

# 10. Board

The default board should feel like a modern software-team board.

Columns are project-configurable.

Default statuses:

- Backlog
- Todo
- In Progress
- In Review
- Done

Optional:

- Blocked

Each status stores:

- Name
- Color token
- Category: backlog / todo / in_progress / review / done / canceled
- Position

Board card shows:

- Issue key
- Type icon
- Short title
- Priority
- Assignee avatar
- Story points
- Sprint
- Labels
- GitHub/GitLab indicator
- Subtask progress

Interactions:

- Drag and drop across statuses
- Drag reorder inside column
- Quick status change
- Quick assign
- Open issue without losing board context

When moving an issue to a completed status, update completion timestamp.

Optimistic UI updates are required.

---

# 11. Sprints / Cycles

Use the term **Sprint** in the UI. Internal code/entity may use `cycle` if desired, but the product terminology should be consistent.

## Sprint fields

- ID
- Project
- Name
- Goal
- Start date
- End date
- Status: planned / active / completed
- Created by
- Started at
- Completed at

## Sprint lifecycle

Planned → Active → Completed

Rules:

- Only one active sprint per project in MVP.
- Completed sprints become read-only except for administrative corrections.
- Issues can be moved between future/planned sprints.
- Starting a sprint requires dates.
- Completing a sprint asks where unfinished issues should go:
  - Backlog
  - Next sprint
  - Another sprint

## Sprint page

Show:

- Sprint goal
- Start/end dates
- Total issues
- Completed issues
- Remaining issues
- Story points committed
- Story points completed
- Progress percentage
- Burndown chart
- Scope change
- Issues by status
- Issues by assignee
- Unfinished work

## Sprint planning

Provide a 2-pane view:

Left: backlog

Right: selected sprint

Allow drag/drop into sprint.

Show total points in the sprint and warning when capacity is exceeded only if capacity is configured later. Do not invent team capacity in MVP.

---

# 12. Agile reporting

Reports are a core feature, particularly for PM and PO roles.

## Project report

Widgets:

- Open issues
- Completed issues
- Overdue issues
- Active sprint progress
- Story points completed
- Average cycle time
- Issues by status
- Issues by priority
- Issues by type
- Issues by assignee
- Epic progress

## Sprint report

Widgets:

- Burndown
- Committed vs completed points
- Issues completed
- Issues carried over
- Scope added after sprint start
- Scope removed/canceled
- Status distribution
- Assignee distribution

## Team report

Widgets:

- Work assigned per member
- Work completed per member
- Story points completed
- Open vs done
- Overdue work
- Average cycle time

Do NOT present this as a simplistic "developer performance score". The reports are for planning and project visibility, not employee surveillance.

## Product/PO report

Provide:

- Epic progress
- Backlog size
- Priority distribution
- Planned vs completed work
- Sprint velocity trend
- Delivery trend
- High-priority unresolved bugs

## Date filters

- 7 days
- 30 days
- 90 days
- Current quarter
- Custom range

## Export

P0:

- CSV export of report tables

Later:

- PDF
- Scheduled reports

---

# 13. Wiki

Wiki is a real first-class feature, not a textarea on the project settings page.

## Structure

Workspace wiki:

- Root pages
- Nested pages
- Search

Project wiki:

- Project root
- Nested project pages

Each page:

- Title
- Icon/emoji
- Rich text body
- Parent page
- Author
- Last editor
- Created/updated time
- Published state
- Attachments

## Editor

Use TipTap.

Support P0:

- Headings
- Paragraph
- Bold
- Italic
- Strike
- Links
- Bulleted list
- Numbered list
- Check list
- Code inline
- Code block
- Blockquote
- Divider
- Images/files
- Tables
- Mention users

Use an editor that feels like modern documentation software.

## Wiki UX

Left page tree.

Center editor.

Optional right-side page outline.

Autosave with clear saved/saving state.

Keyboard shortcut:

`Cmd/Ctrl + K` for link.

`/` for command menu.

Wiki search should search titles and content using PostgreSQL full-text search in MVP.

---

# 14. Teams

Workspace contains teams.

## Team fields

- Name
- Key
- Description
- Icon
- Members
- Lead

## Team page

Show:

- Members
- Active projects
- Current sprint work
- Open issues
- Recently completed issues
- Team activity

Team membership should make assigning and filtering issues easier.

---

# 15. Permissions / RBAC

## Workspace roles

- Owner
- Admin
- Member

## Project roles

- Project Admin
- Project Manager
- Product Owner
- Member

## Basic policy

Owner:

Everything.

Admin:

Workspace configuration, users, teams, integrations, SMTP, all projects.

Project Admin:

Project configuration, workflow, sprint management, project reports.

Project Manager:

Board, backlog, sprints, reports, issues.

Product Owner:

Backlog, epics, priorities, sprint planning, reports, issues.

Member:

View project, create/edit issues, comment, update own assigned work.

Only authorized users may access reports containing project/team execution data.

Permission checks must happen in the Go backend. Frontend hiding is not security.

---

# 16. Notifications

Build a provider abstraction.

```go
type NotificationProvider interface {
    Send(ctx context.Context, notification Notification) error
}
```

Initial providers:

- In-app
- SMTP email

Later:

- Slack
- Discord
- Teams
- Webhook
- Push

## Notification events P0

- Issue assigned
- Mentioned in comment
- Issue commented
- Issue status changed while subscribed
- Sprint started
- Sprint completed
- High priority issue created
- Linked PR/MR opened
- Linked PR/MR merged

## User preferences

Per event:

- In-app on/off
- Email on/off

Provide a global digest setting later.

## SMTP settings

Admin screen:

- SMTP host
- Port
- Username
- Password
- TLS mode
- From name
- From address
- Reply-to

Add a "Send test email" button.

Secrets must never be returned from the API after save.

Store encrypted secrets where practical. At minimum, isolate secrets and never log them.

Email sending must happen asynchronously through the worker.

---

# 17. GitHub integration

GitHub integration is important and should be implemented as a proper integration, not a pasted URL field.

## MVP behavior

1. Workspace admin configures a GitHub App.
2. App installation is linked to the workspace.
3. Admin selects repositories for a project.
4. Application stores repository metadata.
5. GitHub sends webhook events to the Go API.
6. Application matches pull requests to issues.
7. Linked pull requests appear inside issue detail.
8. Pull request state can automatically move the linked issue through configurable mapped statuses.

GitHub supports repository webhooks and GitHub Apps can subscribe to events such as pull-request activity; use the webhook rather than polling for normal synchronization.

## Linking syntax

Recognize issue keys in:

- Pull request title
- Pull request body
- Source branch name

Example:

`ENG-123 add billing retry logic`

The integration should find `ENG-123` and link the PR.

## PR states

Normalize external state to:

- Draft
- Open
- Merged
- Closed

Store:

- External provider
- External ID
- URL
- Repository
- Number
- Title
- Author
- State
- Draft state
- Head branch
- Base branch
- Created time
- Updated time
- Merged time

## Automation mapping

Project integration settings:

- Draft PR → In Review
- Open PR → In Review
- Merged PR → Done
- Closed unmerged PR → optionally leave state unchanged or return to previous state

Make mappings configurable.

## Webhook endpoint

```text
POST /api/v1/integrations/github/webhook
```

Verify GitHub webhook signatures before processing events.

Persist incoming webhook metadata for debugging/replay.

Never execute expensive work synchronously inside the webhook HTTP response.

---

# 18. GitLab integration

Support:

- GitLab.com
- Self-managed GitLab via configurable base URL

## MVP behavior

1. Admin configures GitLab provider.
2. User/admin authorizes GitLab or supplies an approved access token according to deployment configuration.
3. Application discovers accessible projects.
4. Admin links a GitLab project/repository to a Issues project.
5. Application configures/records the webhook endpoint.
6. Merge requests are linked to Issues issues by issue key.
7. MR status updates the linked issue according to configurable mapping.

GitLab supports OAuth 2.0, merge-request APIs, and project/group webhooks. Project webhooks can subscribe to merge request, issue, pipeline and push events.

## Linking syntax

Recognize:

`ENG-123`

in:

- MR title
- MR description
- source branch name

## MR states

Normalize to:

- Draft
- Open
- Merged
- Closed

Store normalized external fields using the same schema as GitHub where possible.

## Webhook endpoint

```text
POST /api/v1/integrations/gitlab/webhook
```

Validate configured webhook tokens/signatures.

Store webhook deliveries for debugging and replay.

---

# 19. External code activity model

Do not build GitHub-specific columns throughout the database.

Use provider-neutral entities:

```text
code_integrations
external_repositories
external_code_items
external_code_events
issue_code_links
```

Provider-specific data may live in JSONB where appropriate, but important query fields should be first-class database columns.

Example normalized external code item:

```text
provider
repository_id
external_id
number
kind = pull_request | merge_request
state
is_draft
title
url
author_name
author_avatar
source_branch
base_branch
opened_at
updated_at
merged_at
closed_at
raw_payload JSONB
```

---

# 20. Files and S3

All uploaded files should use S3-compatible object storage.

The application must support:

- AWS S3
- MinIO
- Other S3-compatible storage

Do not store binary attachments inside PostgreSQL.

## Upload flow

Preferred flow:

1. Frontend requests upload URL.
2. Backend validates permission and file metadata.
3. Backend generates a presigned PUT URL.
4. Browser uploads directly to S3.
5. Browser confirms upload.
6. Backend stores metadata.

## Attachment table

Store:

- ID
- Workspace
- Object key
- Original filename
- MIME type
- Size
- Uploader
- Entity type
- Entity ID
- Created at

Use deterministic object paths such as:

```text
workspaces/{workspace_id}/projects/{project_id}/issues/{issue_id}/{uuid}-{filename}
```

Never trust a user-supplied path.

---

# 21. Search

P0 search should be fast and useful.

Global search across:

- Issues
- Projects
- Teams
- Wiki pages

Issue search supports:

- Key
- Title
- Description
- Labels
- Assignee

Use PostgreSQL full-text search initially.

Add trigram indexes for fuzzy title/key search.

Later:

- OpenSearch
- Meilisearch

Do not introduce another search service in the weekend MVP.

---

# 22. Command menu

This is important to the UX.

Keyboard shortcut:

`Cmd/Ctrl + K`

Actions:

- Create issue
- Search issue
- Go to project
- Go to sprint
- Go to wiki page
- Open my work
- Open reports
- Toggle theme
- Settings

Global quick-create shortcut:

`C`

Project issue create:

`N`

Do not use shortcuts that conflict with normal text editing.

---

# 23. Theme

Support:

- Light
- Dark
- System

Use semantic design tokens instead of hardcoded colors in components.

Status/priority colors should remain distinguishable in light and dark themes.

---

# 24. Backend architecture

Use a **modular monolith** in Go.

Do not create microservices.

Recommended backend stack:

- Go 1.27.x
- Chi router
- pgx
- sqlc
- PostgreSQL
- goose or Atlas for migrations
- River or an equivalent PostgreSQL-backed job queue
- S3 SDK
- OpenTelemetry-compatible logging/tracing hooks

The exact library choices may change if an equivalent implementation is clearly simpler, but the architectural rules should not.

## Suggested repository structure

```text
/
├── backend/
│   ├── cmd/
│   │   └── api/                    # Go HTTP server entrypoint
│   │
│   ├── internal/
│   │   ├── auth/
│   │   ├── workspace/
│   │   ├── team/
│   │   ├── project/
│   │   ├── issue/
│   │   ├── sprint/
│   │   ├── wiki/
│   │   ├── report/
│   │   ├── notification/
│   │   ├── integration/
│   │   │   ├── github/
│   │   │   └── gitlab/
│   │   ├── storage/
│   │   ├── search/
│   │   ├── activity/
│   │   ├── outbox/
│   │   └── platform/
│   │
│   ├── db/
│   │   ├── migrations/
│   │   └── queries/
│   │
│   ├── pkg/
│   │   └── ...
│   │
│   ├── go.mod
│   └── go.sum
│
├── web/
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── hooks/
│   ├── lib/
│   ├── types/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── deploy/
│   ├── docker/
│   │   ├── backend/
│   │   └── web/
│   │
│   ├── compose/
│   │   ├── docker-compose.yml
│   │   ├── docker-compose.dev.yml
│   │   └── docker-compose.prod.yml
│   │
│   ├── nginx/
│   │   └── ...
│   │
│   └── scripts/
│       ├── start.sh
│       ├── migrate.sh
│       └── backup.sh
│
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── integrations/
│   └── development/
│
├── scripts/
│   ├── seed/
│   ├── dev/
│   └── ci/
│
├── AGENTS.md
├── README.md
└── .env.example
```

If the implementation is cleaner with `/api` and `/web` at the root, that is acceptable, but preserve clear ownership boundaries.

---

# 25. Backend package rules

Each domain package should contain:

- Models/domain types
- Repository interfaces
- Service logic
- HTTP handlers
- Validation

Avoid enormous `handlers.go` files.

Example:

```text
internal/issue/
    model.go
    repository.go
    service.go
    handler.go
    validator.go
```

Handlers should be thin.

Business rules belong in services/domain logic.

Database access belongs in repositories/generated sqlc code.

---

# 26. API design

Use REST JSON APIs.

Base path:

```text
/api/v1
```

Use standard HTTP status codes.

Use cursor pagination for large collections.

Use consistent error responses:

```json
{
  "error": {
    "code": "issue_not_found",
    "message": "Issue ENG-123 was not found",
    "request_id": "..."
  }
}
```

Every request should have a request ID.

Return it in a response header:

```text
X-Request-ID
```

---

# 27. Core API endpoints

## Auth

```text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
GET    /api/v1/auth/me
POST   /api/v1/auth/forgot-password
POST   /api/v1/auth/reset-password
```

## Workspaces

```text
GET    /api/v1/workspaces
POST   /api/v1/workspaces
GET    /api/v1/workspaces/:workspaceId
PATCH  /api/v1/workspaces/:workspaceId
```

## Members

```text
GET    /api/v1/workspaces/:workspaceId/members
POST   /api/v1/workspaces/:workspaceId/members/invite
PATCH  /api/v1/workspaces/:workspaceId/members/:memberId
DELETE /api/v1/workspaces/:workspaceId/members/:memberId
```

## Teams

```text
GET    /api/v1/workspaces/:workspaceId/teams
POST   /api/v1/workspaces/:workspaceId/teams
GET    /api/v1/teams/:teamId
PATCH  /api/v1/teams/:teamId
POST   /api/v1/teams/:teamId/members
DELETE /api/v1/teams/:teamId/members/:memberId
```

## Projects

```text
GET    /api/v1/workspaces/:workspaceId/projects
POST   /api/v1/workspaces/:workspaceId/projects
GET    /api/v1/projects/:projectId
PATCH  /api/v1/projects/:projectId
DELETE /api/v1/projects/:projectId
```

## Issues

```text
GET    /api/v1/projects/:projectId/issues
POST   /api/v1/projects/:projectId/issues
GET    /api/v1/issues/:issueId
PATCH  /api/v1/issues/:issueId
DELETE /api/v1/issues/:issueId
POST   /api/v1/issues/:issueId/comments
GET    /api/v1/issues/:issueId/comments
POST   /api/v1/issues/:issueId/links
DELETE /api/v1/issues/:issueId/links/:linkId
POST   /api/v1/issues/:issueId/attachments
```

## Board

```text
GET    /api/v1/projects/:projectId/board
POST   /api/v1/projects/:projectId/statuses
PATCH  /api/v1/projects/:projectId/statuses/:statusId
PATCH  /api/v1/issues/:issueId/position
PATCH  /api/v1/issues/:issueId/status
```

## Sprints

```text
GET    /api/v1/projects/:projectId/sprints
POST   /api/v1/projects/:projectId/sprints
GET    /api/v1/sprints/:sprintId
PATCH  /api/v1/sprints/:sprintId
POST   /api/v1/sprints/:sprintId/start
POST   /api/v1/sprints/:sprintId/complete
POST   /api/v1/sprints/:sprintId/issues
DELETE /api/v1/sprints/:sprintId/issues/:issueId
```

## Wiki

```text
GET    /api/v1/projects/:projectId/wiki/pages
POST   /api/v1/projects/:projectId/wiki/pages
GET    /api/v1/wiki/pages/:pageId
PATCH  /api/v1/wiki/pages/:pageId
DELETE /api/v1/wiki/pages/:pageId
```

## Reports

```text
GET /api/v1/projects/:projectId/reports/overview
GET /api/v1/projects/:projectId/reports/sprints/:sprintId
GET /api/v1/projects/:projectId/reports/team
GET /api/v1/projects/:projectId/reports/epics
GET /api/v1/workspaces/:workspaceId/reports/overview
```

## Notifications

```text
GET   /api/v1/notifications
POST  /api/v1/notifications/:id/read
POST  /api/v1/notifications/read-all
GET   /api/v1/notification-preferences
PATCH /api/v1/notification-preferences
```

## Integrations

```text
GET   /api/v1/workspaces/:workspaceId/integrations
POST  /api/v1/workspaces/:workspaceId/integrations/github/connect
POST  /api/v1/workspaces/:workspaceId/integrations/gitlab/connect
GET   /api/v1/integrations/github/callback
GET   /api/v1/integrations/gitlab/callback
POST  /api/v1/integrations/github/webhook
POST  /api/v1/integrations/gitlab/webhook
```

## Storage

```text
POST /api/v1/storage/presign
POST /api/v1/storage/complete
```

---

# 28. Database model

Use UUID/ULID identifiers.

PostgreSQL should store the durable state.

Core tables:

```text
users
sessions
password_resets
workspaces
workspace_members
teams
team_members
projects
project_members
project_statuses
project_labels
issues
issue_labels
issue_assignees
issue_links
issue_comments
issue_attachments
sprints
sprint_issues
wiki_pages
notifications
notification_preferences
notification_deliveries
activity_events
files
code_integrations
external_repositories
external_code_items
issue_code_links
webhook_deliveries
outbox_events
jobs / queue tables
```

## Important database constraints

- Unique workspace slug
- Unique project key inside workspace
- Unique issue number per project
- Unique `(sprint_id, issue_id)`
- Unique external item identity per provider/repository
- Foreign keys everywhere appropriate
- Soft delete only where it materially simplifies recovery/audit behavior

Avoid a universal "entity" table that weakens referential integrity.

---

# 29. Issue statuses

Status configuration is project-specific.

Fields:

```text
id
project_id
name
category
color
position
is_default
is_terminal
created_at
updated_at
```

Default configuration:

```text
Backlog      -> backlog
Todo         -> todo
In Progress  -> in_progress
In Review    -> review
Done         -> done
```

The status category drives reporting logic, not the human-readable status name.

---

# 30. Activity / audit timeline

Every important mutation should emit an activity event.

Examples:

- Issue created
- Title changed
- Status changed
- Assignee changed
- Priority changed
- Sprint changed
- Label added/removed
- Comment added
- PR/MR linked
- PR/MR merged
- Wiki page updated

Store both structured fields and a display-friendly event type.

The frontend renders events using localized templates.

Do not store only a preformatted sentence.

---

# 31. Event-driven internal architecture

Use an outbox pattern.

Example flow:

```text
HTTP request
   ↓
DB transaction
   ↓
Domain mutation + outbox_event
   ↓
worker claims event
   ↓
notifications / integration processing / analytics updates
```

This avoids sending emails or calling GitHub/GitLab APIs inside a database transaction.

Use PostgreSQL-backed jobs so Redis is not required for the MVP.

---

# 32. Authentication

MVP:

- Email/password
- Session cookies
- Password reset by SMTP

Security:

- Argon2id password hashing
- Secure random session tokens
- Store hashed session tokens server-side
- HttpOnly cookie
- Secure cookie in production
- SameSite=Lax
- Session expiry
- Logout invalidation
- Rate limiting on login/password-reset endpoints
- Generic forgot-password response to avoid user enumeration

Later:

- Google OAuth
- GitHub OAuth
- GitLab OAuth
- OIDC
- SAML

Do not use JWT as the default browser session mechanism unless there is a strong reason.

---

# 33. Configuration

Environment variables should look like:

```env
APP_ENV=development
APP_URL=http://localhost:3000
API_URL=http://localhost:8080

DATABASE_URL=postgres://...

SESSION_COOKIE_NAME=Issues_session
SESSION_TTL=720h

S3_ENDPOINT=http://minio:9000
S3_REGION=us-east-1
S3_BUCKET=Issues
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
S3_FORCE_PATH_STYLE=true

SMTP_HOST=...
SMTP_PORT=587
SMTP_USERNAME=...
SMTP_PASSWORD=...
SMTP_FROM_EMAIL=...
SMTP_FROM_NAME=Issues

GITHUB_APP_ID=...
GITHUB_APP_PRIVATE_KEY=...
GITHUB_APP_WEBHOOK_SECRET=...
GITHUB_APP_CLIENT_ID=...
GITHUB_APP_CLIENT_SECRET=...

GITLAB_BASE_URL=https://gitlab.com
GITLAB_CLIENT_ID=...
GITLAB_CLIENT_SECRET=...
GITLAB_WEBHOOK_SECRET=...
```

Never commit secrets.

Provide `.env.example` with safe placeholders.

---

# 34. Docker Compose

Minimum services:

```text
postgres
minio
api
web
caddy (optional but recommended)
```

The simplest production deployment should be:

```text
Internet
   ↓
Caddy
   ├── /       → Next.js
   └── /api/*  → Go API
                  ├── PostgreSQL
                  └── S3/MinIO
```

Worker should run as part of the Go API binary unless operational separation is clearly useful.

Support a `worker` command in the same binary for future separation:

```bash
Issues api
Issues worker
```

For weekend simplicity, Compose can run both commands from the same image.

---

# 35. Seed/demo data

Provide a development seed command:

```bash
go run ./apps/api seed
```

Seed:

Workspace:

`Acme Software`

Teams:

- Engineering
- Product
- Design

Projects:

- Platform
- Mobile

Statuses:

- Backlog
- Todo
- In Progress
- In Review
- Done

Create:

- 2 sprints
- 25–40 issues
- several epics
- labels
- comments
- wiki pages
- reportable activity history

The dashboard should look alive immediately after running seed.

---

# 36. Loading / empty / error states

Every major screen needs:

- Loading skeleton
- Empty state
- Error state
- Retry action

Examples:

Board:

`No issues match these filters.`

Backlog:

`Your backlog is empty. Create the first issue.`

Wiki:

`No pages yet. Create your project home page.`

Do not show blank white panels during data loading.

---

# 37. Frontend data strategy

Use TanStack Query for server state.

Rules:

- Never duplicate server data unnecessarily in global React state.
- URL should own filter/sort state where possible.
- Optimistic updates for board movements and simple metadata changes.
- Invalidate narrowly.
- Avoid refetching the entire project after every tiny mutation.

Use React context only for genuinely global concerns such as authenticated user and theme.

---

# 38. Real-time behavior

Do NOT require WebSockets for the weekend MVP.

Use:

- optimistic local updates
- targeted refetching
- optional short polling on active sprint/notifications later

Design interfaces so WebSocket/SSE can be added later.

---

# 39. Observability

Backend:

- Structured JSON logs
- Request ID
- Error logs
- Integration webhook logs
- Job success/failure logs

Expose:

```text
GET /healthz
GET /readyz
```

Health checks:

- API process alive
- database connection

Readiness can additionally check required dependencies where appropriate.

---

# 40. Security requirements

P0:

- Validate all input on backend.
- Authorize every resource access.
- Never trust workspace/project IDs supplied by the client.
- Parameterized SQL only.
- Signed webhook validation.
- Secure cookies.
- Passwords hashed with Argon2id.
- Rate limit authentication endpoints.
- Do not log tokens, cookies, passwords or OAuth credentials.
- Presigned S3 URLs with short expirations.
- Restrict upload MIME/size by policy.
- Sanitize/render rich text safely.
- Protect against stored XSS in wiki/comments.
- Protect against open redirects in OAuth callbacks.

---

# 41. Testing

## Backend

Unit tests:

- Issue key generation
- Sprint lifecycle
- Sprint completion behavior
- Status transitions
- Permission checks
- GitHub issue-key parsing
- GitLab issue-key parsing
- Webhook signature verification
- Notification preference resolution

Integration tests:

- Create workspace
- Create project
- Create issue
- Move issue between statuses
- Start sprint
- Complete sprint
- Create wiki page
- Upload metadata

## Frontend

At minimum:

- Login flow
- Project navigation
- Create issue
- Board drag/drop
- Issue drawer
- Sprint planning
- Wiki editing

Use Playwright for a few critical end-to-end flows.

---

# 42. Accessibility

P0:

- Keyboard accessible controls
- Visible focus states
- Semantic buttons/links
- Dialog focus management
- Screen-reader labels for icon-only controls
- Color should not be the only signal

Test keyboard navigation for:

- Sidebar
- Board
- Issue drawer
- Command menu
- Wiki editor

---

# 43. Performance goals

For a normal small-team installation:

- Project board initial render should feel immediate.
- Issue list pagination should be cursor based.
- Avoid N+1 SQL queries.
- Use indexes for common filters.
- Use virtualization for large issue lists.
- Do not request full descriptions for list cards.
- Fetch issue detail separately.

Recommended indexes:

```text
issues(project_id, status_id, position)
issues(project_id, sprint_id)
issues(project_id, assignee_id)
issues(project_id, priority)
issues(project_id, updated_at DESC)
issue_comments(issue_id, created_at)
sprint_issues(sprint_id, issue_id)
wiki_pages(project_id, parent_id, position)
notifications(user_id, read_at, created_at DESC)
external_code_items(provider, external_id)
```

Add full-text/trigram indexes after measuring query patterns.

---

# 44. Report calculation strategy

Do not precompute everything on day one.

Use SQL queries for:

- Counts
- distributions
- sprint progress
- points completed
- overdue work

For expensive historical metrics later, add materialized/report tables.

Sprint burndown should use activity history/snapshots rather than only current issue state, because historical charts need historical values.

A simple MVP strategy:

- Store daily sprint snapshots in `sprint_metric_snapshots`.
- Worker creates/update one snapshot per active sprint per day.
- Backfill from activity data only when required.

---

# 45. Issue filtering language

MVP should provide a UI filter builder.

Do not build a full JQL parser during the weekend.

Supported filters:

- status
- priority
- assignee
- reporter
- type
- sprint
- epic
- label
- due date
- created date
- updated date

Later:

JQL-like advanced query syntax.

---

# 46. Bulk operations

P0 bulk operations:

- Change status
- Change priority
- Assign
- Add/remove label
- Move sprint
- Delete/archive

Require confirmation for destructive actions.

---

# 47. Project settings

Sections:

### General

- Name
- Identifier
- Description
- Icon
- Project lead
- Product owner

### Workflow

- Statuses
- Ordering
- Terminal status

### Labels

- Create/edit/archive labels

### Members

- Add/remove project members
- Role assignment

### Integrations

- GitHub
- GitLab

### Notifications

- Project notification defaults

---

# 48. Workspace settings

Sections:

- General
- Members
- Teams
- Projects
- SMTP
- Integrations
- Security
- Appearance

Admin-only:

- SMTP configuration
- GitHub App configuration
- GitLab OAuth/configuration
- workspace membership

---

# 49. GitHub/GitLab integration UX

Do not make the integration page a developer-only configuration dump.

Design a polished setup wizard.

## Step 1 — Connect

Show provider card:

- GitHub logo
- GitLab logo
- Connected/disconnected state

## Step 2 — Repositories

Searchable repository/project list.

Columns:

- Name
- Provider
- Default branch
- Linked PM project
- Status

## Step 3 — Automation

Explain in plain language:

`When PR/MR opens → move issue to In Review`

`When PR/MR merges → move issue to Done`

Then let admin map statuses.

## Step 4 — Webhook health

Show:

- Connected
- Last event
- Last successful event
- Last error
- Retry/replay

This is much better than just showing a webhook URL.

---

# 50. Webhook processing

Persist every webhook delivery:

```text
id
provider
external_delivery_id
event_type
received_at
signature_valid
processing_status
attempts
payload_json
error_message
processed_at
```

Rules:

- Verify signature/token first.
- Deduplicate by provider delivery ID where available.
- Return 2xx quickly after persisting the payload.
- Process asynchronously.
- Make processing idempotent.
- Store errors.
- Allow admin replay later.

---

# 51. Developer experience

README must include:

1. Requirements
2. Local setup
3. Environment variables
4. Database migration
5. Seed data
6. Start API
7. Start frontend
8. Start Docker Compose
9. MinIO setup
10. GitHub App setup
11. GitLab setup
12. SMTP setup
13. Running tests

Provide Makefile commands:

```text
make dev
make api
make web
make test
make lint
make migrate
make seed
make docker-up
make docker-down
```

---

# 52. Agent coding rules

Agents must follow these rules:

## Rule 1 — Do not overengineer

Prefer the simplest design that satisfies current requirements.

## Rule 2 — Do not create microservices

One Go codebase, one PostgreSQL database, one S3-compatible storage system.

## Rule 3 — Backend owns truth

Frontend permissions and validation are UX only. Backend is authoritative.

## Rule 4 — UI before polish later is not acceptable

The core board, issue drawer, backlog and sprint experience must be high quality before adding peripheral features.

## Rule 5 — Reuse components

Create shared primitives for:

- Avatar
- Badge
- Status badge
- Priority badge
- Issue key
- Assignee picker
- Label picker
- Command menu
- Date picker
- Data table
- Drawer
- Confirm dialog
- Empty state
- Skeleton

## Rule 6 — No dead buttons

A visible action must work or be clearly marked as coming later.

## Rule 7 — No fake data in production paths

Seed data is allowed only behind explicit development/seed functionality.

## Rule 8 — Every feature ends with tests

Do not pile up untested backend logic.

## Rule 9 — Database migrations are mandatory

Never manually change the database schema without a migration.

## Rule 10 — Keep the API documented

Maintain an OpenAPI specification from the start.

---

# 53. Agent ownership split

For multiple coding agents, use strict directory ownership.

## Agent A — Backend core

Own:

- `/internal/auth`
- `/internal/workspace`
- `/internal/team`
- `/internal/project`
- `/internal/issue`
- `/internal/sprint`
- `/db`

Deliver:

- migrations
- repositories
- services
- API handlers
- tests

## Agent B — Frontend/core UX

Own:

- `/web`
- frontend API client/types

Deliver:

- app shell
- sidebar
- project navigation
- issue list
- board
- backlog
- sprint pages
- issue drawer
- command menu

## Agent C — Wiki/reports

Own:

- `/internal/wiki`
- `/internal/report`
- related `/web/features/wiki`
- related `/web/features/reports`

Deliver:

- wiki
- analytics queries
- report endpoints
- report UI

## Agent D — Integrations/notifications

Own:

- `/internal/integration`
- `/internal/notification`
- webhook handling
- SMTP

Deliver:

- GitHub
- GitLab
- webhooks
- in-app notifications
- email

## Agent E — QA/release

Own:

- `/deploy`
- `/docs`
- test automation
- CI

Deliver:

- Docker Compose
- seed data
- Playwright flows
- API tests
- CI
- README

Agents must not rewrite another agent's area without explicit coordination.

---

# 54. Parallel work strategy

Backend and frontend may proceed in parallel after API contracts are defined.

Before implementation, create:

```text
/docs/api-contract.md
/docs/domain-model.md
/docs/ui-routes.md
```

The frontend can use mocked responses matching the real API contract while backend work is ongoing.

Once the backend endpoint is ready, replace mocks with real API calls.

---

# 55. UI route map

Suggested Next.js routes:

```text
/login
/register
/forgot-password
/reset-password

/w/[workspaceSlug]
/w/[workspaceSlug]/my-work
/w/[workspaceSlug]/inbox
/w/[workspaceSlug]/teams
/w/[workspaceSlug]/projects
/w/[workspaceSlug]/reports
/w/[workspaceSlug]/wiki
/w/[workspaceSlug]/settings

/w/[workspaceSlug]/projects/[projectKey]
/w/[workspaceSlug]/projects/[projectKey]/overview
/w/[workspaceSlug]/projects/[projectKey]/backlog
/w/[workspaceSlug]/projects/[projectKey]/board
/w/[workspaceSlug]/projects/[projectKey]/sprints
/w/[workspaceSlug]/projects/[projectKey]/sprints/[sprintId]
/w/[workspaceSlug]/projects/[projectKey]/issues
/w/[workspaceSlug]/projects/[projectKey]/epics
/w/[workspaceSlug]/projects/[projectKey]/wiki
/w/[workspaceSlug]/projects/[projectKey]/reports
/w/[workspaceSlug]/projects/[projectKey]/settings
```

Issue URL should be shareable:

```text
/w/acme/projects/ENG/issues/ENG-123
```

Opening it directly should load the issue context correctly.

---

# 56. Critical UI workflows

These must be excellent.

## Workflow A — Create issue

1. Press `C`.
2. Compact create dialog opens.
3. Type title.
4. Select type/status/priority/assignee/sprint.
5. Create.
6. Issue appears immediately in current context.
7. Open issue drawer automatically only if configured.

## Workflow B — Sprint planning

1. Open Backlog.
2. Select Sprint Planning.
3. Drag backlog issues into active/planned sprint.
4. See point total update instantly.
5. Start sprint.

## Workflow C — Developer work

1. Open My Work.
2. Open issue.
3. Update status.
4. Add comment.
5. Add branch/PR automatically through integration or via detected key.
6. Merge PR.
7. Issue moves to Done.

## Workflow D — PM review

1. Open Project Reports.
2. See sprint health.
3. Inspect burndown.
4. See carry-over work.
5. Filter by team/assignee/priority.
6. Export CSV.

## Workflow E — Documentation

1. Open project Wiki.
2. Select/create page.
3. Edit in TipTap.
4. Attach image/file.
5. Save automatically.
6. Search page later globally.

---

# 57. Accessibility of dense UI

Dense does not mean inaccessible.

Use:

- 36–40px standard row height where appropriate
- larger hit areas for buttons
- tooltip only as supplementary information
- visible text for important actions
- keyboard navigation

Icon-only buttons must have tooltip + accessible label.

---

# 58. Analytics implementation notes

Metrics definitions must be explicit.

## Velocity

Velocity = sum of completed story points per completed sprint.

Do not count canceled issues as completed.

## Sprint completion

```text
completed_points / committed_points * 100
```

Handle zero committed points gracefully.

## Cycle time

For MVP:

`time from first transition into In Progress until first transition into Done`

If an issue never reaches In Progress, cycle time is null.

## Lead time

`created_at → completed_at`

## Carry over

Issue was assigned to sprint but was not terminal when sprint completed.

These definitions must live in code comments and `/docs/metrics.md`.

---

# 59. P0 feature checklist

The MVP is not done until all of these are working:

### Authentication

- [ ] Register
- [ ] Login
- [ ] Logout
- [ ] Password reset

### Workspace

- [ ] Workspace creation
- [ ] Members
- [ ] Roles

### Team

- [ ] Team creation
- [ ] Members

### Project

- [ ] Create project
- [ ] Project settings
- [ ] Members
- [ ] Workflow statuses

### Issues

- [ ] Create
- [ ] Edit
- [ ] Delete/archive
- [ ] Assign
- [ ] Status
- [ ] Priority
- [ ] Labels
- [ ] Sprint
- [ ] Epic/parent
- [ ] Story points
- [ ] Comments
- [ ] Attachments
- [ ] Relationships
- [ ] Activity timeline

### Agile

- [ ] Backlog
- [ ] Sprint planning
- [ ] Start sprint
- [ ] Active sprint
- [ ] Complete sprint
- [ ] Board
- [ ] Drag/drop
- [ ] Burndown

### Wiki

- [ ] Page tree
- [ ] Rich editor
- [ ] Nested pages
- [ ] Attachments
- [ ] Search

### Reports

- [ ] Project overview report
- [ ] Sprint report
- [ ] Team report
- [ ] Epic report
- [ ] CSV export

### Integrations

- [ ] GitHub repository connection
- [ ] GitHub PR linking
- [ ] GitHub webhook
- [ ] GitLab project connection
- [ ] GitLab MR linking
- [ ] GitLab webhook
- [ ] Status automation

### Notifications

- [ ] In-app notifications
- [ ] Email notifications
- [ ] Preferences
- [ ] SMTP configuration
- [ ] Test email

### Storage

- [ ] S3 presigned upload
- [ ] File metadata
- [ ] Attachment rendering

### Deployment

- [ ] Docker Compose
- [ ] Postgres migrations
- [ ] Seed data
- [ ] Health checks
- [ ] README

---

# 60. P1 roadmap after weekend

After the MVP is stable:

1. Full GitHub issue synchronization
2. Full GitLab issue synchronization
3. Commits and branch activity
4. GitHub/GitLab OAuth improvements
5. Saved views
6. Advanced filters
7. Custom fields
8. Subtask progress rollups
9. Calendar view
10. Roadmap view
11. Milestones
12. Dependencies visualization
13. Notifications center improvements
14. Scheduled report emails
15. PDF reports
16. Slack/Discord
17. Webhooks for Issues
18. API tokens
19. OIDC/SAML
20. Audit log UI
21. Import from Jira
22. Import from Plane

---

# 61. P2 roadmap

- Automation rules
- Advanced portfolio dashboards
- Capacity planning
- Time tracking
- SLA reporting
- Custom dashboards
- Plugin architecture
- AI assistant
- Mobile app
- Desktop app

---

# 62. Weekend execution plan

This is intentionally aggressive.

## Phase 0 — First 60–90 minutes

- Create monorepo.
- Create Next.js app.
- Create Go API.
- Create PostgreSQL container.
- Add migrations.
- Add shared environment handling.
- Define OpenAPI skeleton.
- Create initial UI shell.

Output:

App boots locally with login page and workspace shell.

## Phase 1 — Core domain

- Auth
- Workspace
- Members
- Projects
- Statuses
- Issues

Output:

Can create a project and create/edit issues.

## Phase 2 — Agile

- Backlog
- Sprint model
- Sprint planning
- Board
- Drag/drop
- Sprint start/complete
- Burndown data

Output:

The product already feels like a Jira-style Agile tracker.

## Phase 3 — UI quality pass

- Inline issue editing
- Issue drawer
- Keyboard shortcuts
- Fast filters
- Empty/loading states
- Dark mode
- Mobile-responsive basics

Do not postpone this phase indefinitely.

## Phase 4 — Wiki + reports

- TipTap
- Page tree
- Search
- Project report
- Sprint report
- Team report

## Phase 5 — Integrations

- GitHub App setup
- PR webhook
- PR linking
- status automation
- GitLab setup
- MR webhook
- MR linking
- status automation

## Phase 6 — Notifications + release

- SMTP
- In-app notifications
- Job queue
- Docker Compose
- Seed data
- Playwright smoke tests
- README

---

# 63. What the final demo must show

The demo should be possible from a clean Docker Compose installation.

Demo script:

1. Sign in.
2. Open Acme Software.
3. Open Engineering project.
4. Show Board.
5. Create `ENG-201`.
6. Drag it to In Progress.
7. Assign it to a developer.
8. Open Sprint Planning.
9. Add issue to Sprint 4.
10. Open Sprint 4.
11. Show burndown/report page.
12. Open issue.
13. Add a comment.
14. Show GitHub PR link.
15. Merge PR in GitHub.
16. Refresh or receive webhook.
17. Issue becomes Done.
18. Show notification.
19. Open Wiki.
20. Create/edit a documentation page.
21. Show project report.

If this flow works smoothly, the MVP is successful.

---

# 64. Final acceptance criteria

The application is accepted when:

- A developer can manage their work without leaving the app for normal PM tasks.
- A PO can manage backlog, epics and sprints.
- A PM can understand sprint/project health from reports.
- A developer can see linked GitHub/GitLab code activity from an issue.
- A team can store project documentation in the wiki.
- Notifications can be delivered in-app and by SMTP.
- Files are stored in S3-compatible storage.
- Everything runs self-hosted with Docker Compose.
- The core UI feels polished and coherent.
- No critical path requires manually editing the database.
- The project has migrations, seed data, tests and documentation.

---

# 65. Final instruction to coding agents

Build this product as a **real, cohesive Agile PM application**, not as a collection of CRUD pages.

Before coding:

1. Read this entire specification.
2. Build the domain model and API contract.
3. Define the UI route map and design tokens.
4. Implement the core end-to-end issue workflow first.
5. Keep the frontend and backend contracts stable.
6. Test each vertical slice before expanding scope.
7. Prefer a small number of excellent workflows over many shallow features.

The most important screens are:

1. Project Board
2. Backlog
3. Sprint Planning
4. Issue Drawer/Detail
5. Project Reports
6. Wiki
7. Global Sidebar / Navigation

Spend disproportionate effort on those screens.

The product should make a developer think:

> "This feels like a real Jira/Plane alternative, but simpler and self-hosted."

That is the target.
