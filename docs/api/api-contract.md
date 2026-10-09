# API Contract

Base path: `/api/v1`. REST JSON. Cookie session auth (`issues_session`, HttpOnly).

- Every response carries `X-Request-ID`.
- Errors:

```json
{ "error": { "code": "issue_not_found", "message": "Issue ENG-123 was not found", "request_id": "..." } }
```

- Lists use cursor pagination: query `limit`, `cursor`; response `{ "data": [...], "next_cursor": "..."|null }`.
- Timestamps are RFC3339 UTC. IDs are UUID strings.
- Write endpoints accept only fields they list; unknown fields are ignored.

## Shared shapes

```jsonc
// User
{ "id","email","name","avatar_url","timezone","is_super_admin","created_at" }
// Workspace
{ "id","name","slug","description","icon","owner_id","role","created_at","updated_at" }
// Member
{ "id","user_id","email","name","avatar_url","role","status","created_at" }
// Team
{ "id","workspace_id","name","key","description","icon","lead_id","member_count","created_at" }
// Project
{ "id","workspace_id","name","key","description","icon","lead_id","product_owner_id",
  "project_manager_id","status","issue_count","created_at","updated_at" }
// Status
{ "id","project_id","name","category","color","position","is_default","is_terminal" }
// Label
{ "id","project_id","name","color","description" }
// Sprint
{ "id","project_id","name","goal","start_date","end_date","status",
  "created_by","started_at","completed_at","issue_count","completed_count",
  "story_points_committed","story_points_completed","created_at","updated_at" }
// IssueSummary (lists / board / backlog — no description)
{ "id","key","number","project_id","title","type","status":Status,"priority",
  "assignee":User|null,"reporter":User|null,"sprint_id","epic_id","parent_id",
  "story_points","due_date","labels":[Label],"subtask_total","subtask_done",
  "code_links_count","completed_at","created_at","updated_at" }
// Issue (detail — includes description + relations)
{ ...IssueSummary, "description","environment","start_date","estimate",
  "watchers":[User],"links":[IssueLink],"attachments":[Attachment],
  "code_links":[CodeLink] }
// IssueComment
{ "id","issue_id","author":User,"body","created_at","updated_at","edited":bool }
// IssueLink
{ "id","relation","issue":IssueSummary }
// Attachment
{ "id","filename","mime_type","size_bytes","url","uploaded_by":User,"created_at" }
// CodeLink
{ "id","provider","kind","state","is_draft","number","title","url","author_name",
  "author_avatar","source_branch","base_branch","repository","opened_at","updated_at",
  "merged_at","closed_at" }
// WikiPageSummary
{ "id","workspace_id","project_id","title","icon","parent_id","position",
  "is_published","author":{"id","name","avatar_url"},"updated_at" }
// WikiPage (detail) = summary + "body" (HTML) + "last_editor" + "children":[WikiPageSummary]
// Notification
{ "id","type","title","body","entity_type","entity_id","actor":User|null,
  "read_at","created_at" }
// ActivityEvent
{ "id","event_type","field","old_value","new_value","metadata","actor":User|null,
  "issue_id","created_at" }
```

## Auth

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/auth/register` | `{email,name,password}` | `{user}` + session cookie |
| POST | `/auth/login` | `{email,password,remember?}` | `{user}` + session cookie |
| POST | `/auth/logout` | – | `204` |
| GET | `/auth/me` | – | `{user, workspaces:[Workspace]}` |
| GET | `/auth/config` | – | `{registration_enabled, workspace_creation_enabled}` (public) |
| POST | `/auth/forgot-password` | `{email}` | `202` (always generic) |
| POST | `/auth/reset-password` | `{token,password}` | `204` |

`POST /auth/register` returns `403 registration_disabled` when a super admin has
turned registration off. `POST /workspaces` returns `403
workspace_creation_disabled` when workspace creation is off and the caller is not
a super admin.

## Super admin (god mode)

All routes require an authenticated user with `is_super_admin: true`; anyone else
gets `403 forbidden`. Super admins are seeded from the `SUPER_ADMIN_EMAILS` env
var (see `docs/development/setup.md`).

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/admin/settings` | – | `{registration_enabled, workspace_creation_enabled}` |
| PATCH | `/admin/settings` | `{registration_enabled?, workspace_creation_enabled?}` | settings object |
| GET | `/admin/stats` | – | `{users, active_users, super_admins, workspaces}` |
| GET | `/admin/users?q=&limit=&cursor=` | – | `{data:[AdminUser], next_cursor}` |
| PATCH | `/admin/users/:userId` | `{is_active?, is_super_admin?}` | AdminUser |
| GET | `/admin/workspaces?q=&limit=&cursor=` | – | `{data:[AdminWorkspace], next_cursor}` |
| GET | `/admin/workspaces/:workspaceId` | – | workspace + `members:[Member]` |
| DELETE | `/admin/workspaces/:workspaceId` | – | `204` |
| DELETE | `/admin/workspaces/:workspaceId/members/:userId` | – | `204` |

```jsonc
// AdminUser
{ "id","email","name","is_active","is_super_admin","workspace_count","created_at" }
// AdminWorkspace
{ "id","name","slug","icon","owner":{"id","email","name"}|null,"member_count","created_at" }
```

Guard rails: a super admin cannot deactivate or demote themselves
(`cannot_modify_self`), the last active super admin cannot be demoted or
deactivated (`last_super_admin`), and the last workspace owner cannot be removed
(`last_owner`). Deactivating a user revokes all of their sessions immediately.

## Workspaces / members / teams / projects

```
GET    /workspaces
POST   /workspaces                          {name,slug?}
GET    /workspaces/:workspaceId
PATCH  /workspaces/:workspaceId             {name?,description?,icon?}
GET    /workspaces/:workspaceId/members
POST   /workspaces/:workspaceId/members/invite  {email,role}
PATCH  /workspaces/:workspaceId/members/:memberId {role}
DELETE /workspaces/:workspaceId/members/:memberId

GET    /workspaces/:workspaceId/teams
POST   /workspaces/:workspaceId/teams       {name,key?,description?,lead_id?}
GET    /teams/:teamId
PATCH  /teams/:teamId
POST   /teams/:teamId/members               {user_id,role?}
DELETE /teams/:teamId/members/:memberId

GET    /workspaces/:workspaceId/projects
POST   /workspaces/:workspaceId/projects    {name,key,description?,icon?,lead_id?,product_owner_id?}
GET    /projects/:projectId
PATCH  /projects/:projectId
DELETE /projects/:projectId
GET    /projects/:projectId/statuses
POST   /projects/:projectId/statuses        {name,category,color?,position?}
PATCH  /projects/:projectId/statuses/:statusId
GET    /projects/:projectId/labels
POST   /projects/:projectId/labels          {name,color?,description?}
GET    /projects/:projectId/members
POST   /projects/:projectId/members         {user_id,role}
```

## Issues

```
GET    /projects/:projectId/issues?status=&priority=&assignee=&reporter=&type=&sprint=&epic=&label=&due=&q=&limit=&cursor=&sort=
POST   /projects/:projectId/issues
GET    /issues/:issueId            (also accepts key: /issues/ENG-123)
PATCH  /issues/:issueId
DELETE /issues/:issueId            (soft delete / archive)
GET    /issues/:issueId/activity
POST   /issues/:issueId/comments   {body}
GET    /issues/:issueId/comments
PATCH  /issues/:issueId/comments/:commentId  {body}
DELETE /issues/:issueId/comments/:commentId
POST   /issues/:issueId/links      {linked_issue_id,relation}
DELETE /issues/:issueId/links/:linkId
POST   /issues/:issueId/attachments  {file_id}
GET    /issues/:issueId/code-links
POST   /issues/bulk                {issue_ids:[],op:"status"|"priority"|"assign"|"label"|"sprint"|"delete", value}
```

`GET /issues/:issueId` resolves by UUID **or** issue key (`ENG-123`).

## Board

```
GET   /projects/:projectId/board            -> {statuses:[Status], issues:{statusId:[IssueSummary]}}
PATCH /issues/:issueId/status   {status_id}
PATCH /issues/:issueId/position {status_id, before_id?, after_id?}
```

Moving to a terminal (`done`) status sets `completed_at`; moving out clears it.

## Sprints

```
GET    /projects/:projectId/sprints
POST   /projects/:projectId/sprints   {name,goal?,start_date?,end_date?}
GET    /sprints/:sprintId
PATCH  /sprints/:sprintId
POST   /sprints/:sprintId/start       {start_date,end_date}
POST   /sprints/:sprintId/complete    {move_unfinished_to:"backlog"|"next_sprint"|"sprint:<id>"}
POST   /sprints/:sprintId/issues      {issue_ids:[]}
DELETE /sprints/:sprintId/issues/:issueId
GET    /sprints/:sprintId/burndown    -> {points:[{date,remaining,completed,ideal}]}
```

## Wiki

```
GET    /projects/:projectId/wiki/pages        -> tree
POST   /projects/:projectId/wiki/pages        {title,parent_id?,icon?,body?}
GET    /workspaces/:workspaceId/wiki/pages    -> workspace-root tree
POST   /workspaces/:workspaceId/wiki/pages
GET    /wiki/pages/:pageId
PATCH  /wiki/pages/:pageId                     {title?,body?,icon?,parent_id?,is_published?}
DELETE /wiki/pages/:pageId
GET    /search/wiki?q=
```

## Reports

```
GET /projects/:projectId/reports/overview
GET /projects/:projectId/reports/sprints/:sprintId
GET /projects/:projectId/reports/team
GET /projects/:projectId/reports/epics
GET /workspaces/:workspaceId/reports/overview
GET /projects/:projectId/reports/overview?format=csv   (CSV export)
```

Overview response:

```jsonc
{ "open_issues":0,"completed_issues":0,"overdue_issues":0,
  "active_sprint":Sprint|null,"story_points_completed":0,
  "avg_cycle_time_hours":null,"by_status":[{key,label,count}],
  "by_priority":[{key,label,count}],"by_type":[{key,label,count}],
  "by_assignee":[{key,label,count}],"epics":[{id,key,title,progress,open,closed}] }
```

Sprint report adds: `committed_points, completed_points, carried_over,
scope_added, scope_removed, burndown:[...], by_assignee, by_status`.

## Notifications

```
GET   /notifications?unread=true&limit=&cursor=
POST  /notifications/:id/read
POST  /notifications/read-all
GET   /notification-preferences           -> [{event_type,in_app,email}]
PATCH /notification-preferences           {event_type, in_app?, email?}
```

## Integrations

```
GET   /workspaces/:workspaceId/integrations
POST  /workspaces/:workspaceId/integrations/github/connect   {access_token?,install_id?}
POST  /workspaces/:workspaceId/integrations/gitlab/connect   {base_url?,access_token?}
GET   /integrations/github/callback
GET   /integrations/gitlab/callback
GET   /workspaces/:workspaceId/integrations/:integrationId/repositories
POST  /workspaces/:workspaceId/integrations/:integrationId/repositories/sync   (GitHub token: re-import repos)
POST  /workspaces/:workspaceId/integrations/:integrationId/repositories/:repoId/link  {project_id}
GET   /workspaces/:workspaceId/integrations/:integrationId/webhooks   (health)
POST  /integrations/github/webhook
POST  /integrations/gitlab/webhook
POST  /integrations/webhooks/:deliveryId/replay
```

## Storage

```
POST /storage/presign  {filename,mime_type,size,entity_type,entity_id,project_id?,workspace_id}
     -> {upload_url, object_key, file_id, headers}
POST /storage/complete {file_id}
     -> {file}
GET  /files/:fileId/download  -> 302 to presigned GET
```

## SMTP (workspace settings, admin only)

```
GET   /workspaces/:workspaceId/smtp   -> {host,port,username,from_email,from_name,reply_to,tls,configured} (no password)
PUT   /workspaces/:workspaceId/smtp
POST  /workspaces/:workspaceId/smtp/test  {to}
```

## Search / health

```
GET /search?q=&types=issue,project,team,wiki
GET /healthz      -> {status:"ok"}
GET /readyz       -> {status:"ok", checks:{db:true,s3:true}}
```
