-- 0001_init.sql — Issues platform core schema
-- Apply with the embedded migrator (see internal/db/migrate.go).

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================ users / auth
CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text NOT NULL,
    name          text NOT NULL,
    password_hash text NOT NULL,
    avatar_url    text,
    timezone      text NOT NULL DEFAULT 'UTC',
    is_active     boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uidx ON users (lower(email));

CREATE TABLE sessions (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   text NOT NULL UNIQUE,
    user_agent   text,
    ip           text,
    expires_at   timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE password_resets (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    used_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================ workspaces
CREATE TABLE workspaces (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    slug        text NOT NULL UNIQUE,
    description text,
    icon        text,
    owner_id    uuid NOT NULL REFERENCES users(id),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspace_members (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role         text NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
    status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, user_id)
);
CREATE INDEX workspace_members_user_idx ON workspace_members (user_id);

CREATE TABLE workspace_invites (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    email        text NOT NULL,
    role         text NOT NULL DEFAULT 'member',
    token_hash   text NOT NULL UNIQUE,
    invited_by   uuid REFERENCES users(id),
    expires_at   timestamptz NOT NULL,
    accepted_at  timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspace_settings (
    workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
    smtp_config  jsonb,           -- {host,port,username,password_enc,from_email,from_name,reply_to,tls}
    notifications jsonb NOT NULL DEFAULT '{}'::jsonb,
    settings     jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at   timestamptz NOT NULL DEFAULT now()
);

-- ============================================================ teams
CREATE TABLE teams (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name         text NOT NULL,
    key          text,
    description  text,
    icon         text,
    lead_id      uuid REFERENCES users(id),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX teams_workspace_key_uidx ON teams (workspace_id, lower(key)) WHERE key IS NOT NULL;

CREATE TABLE team_members (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id    uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role       text NOT NULL DEFAULT 'member',
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (team_id, user_id)
);

-- ============================================================ projects
CREATE TABLE projects (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id       uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name               text NOT NULL,
    key                text NOT NULL,
    description        text,
    icon               text,
    lead_id            uuid REFERENCES users(id),
    product_owner_id   uuid REFERENCES users(id),
    project_manager_id uuid REFERENCES users(id),
    status             text NOT NULL DEFAULT 'active',
    created_by         uuid REFERENCES users(id),
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    deleted_at         timestamptz
);
CREATE UNIQUE INDEX projects_workspace_key_uidx ON projects (workspace_id, upper(key)) WHERE deleted_at IS NULL;
CREATE INDEX projects_workspace_idx ON projects (workspace_id);

CREATE TABLE project_members (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role       text NOT NULL DEFAULT 'member'
               CHECK (role IN ('admin','manager','product_owner','member')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, user_id)
);

CREATE TABLE project_statuses (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name        text NOT NULL,
    category    text NOT NULL CHECK (category IN ('backlog','todo','in_progress','review','done','canceled')),
    color       text NOT NULL DEFAULT 'gray',
    position    integer NOT NULL DEFAULT 0,
    is_default  boolean NOT NULL DEFAULT false,
    is_terminal boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_statuses_project_idx ON project_statuses (project_id, position);

CREATE TABLE project_labels (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name        text NOT NULL,
    color       text NOT NULL DEFAULT 'gray',
    description text,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX project_labels_project_name_uidx ON project_labels (project_id, lower(name));

-- ============================================================ sprints
CREATE TABLE sprints (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id   uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name         text NOT NULL,
    goal         text,
    start_date   date,
    end_date     date,
    status       text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','completed')),
    created_by   uuid REFERENCES users(id),
    started_at   timestamptz,
    completed_at timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sprints_project_idx ON sprints (project_id, status);
CREATE UNIQUE INDEX sprints_one_active_uidx ON sprints (project_id) WHERE status = 'active';

CREATE TABLE sprint_metric_snapshots (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sprint_id        uuid NOT NULL REFERENCES sprints(id) ON DELETE CASCADE,
    snapshot_date    date NOT NULL,
    total_points     numeric(10,2) NOT NULL DEFAULT 0,
    completed_points numeric(10,2) NOT NULL DEFAULT 0,
    remaining_points numeric(10,2) NOT NULL DEFAULT 0,
    created_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (sprint_id, snapshot_date)
);

-- ============================================================ issues
CREATE TABLE project_issue_counters (
    project_id  uuid PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    last_number bigint NOT NULL DEFAULT 0
);

CREATE TABLE issues (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id    uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id      uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    number          bigint NOT NULL,
    key             text NOT NULL,
    title           text NOT NULL,
    description     text,                       -- sanitized HTML (TipTap output)
    description_text text,                      -- plain text for search
    type            text NOT NULL DEFAULT 'task'
                    CHECK (type IN ('epic','story','task','bug','subtask','spike','incident','improvement')),
    status_id       uuid NOT NULL REFERENCES project_statuses(id),
    priority        text NOT NULL DEFAULT 'medium'
                    CHECK (priority IN ('urgent','high','medium','low','none')),
    assignee_id     uuid REFERENCES users(id),
    reporter_id     uuid REFERENCES users(id),
    sprint_id       uuid REFERENCES sprints(id) ON DELETE SET NULL,
    epic_id         uuid REFERENCES issues(id) ON DELETE SET NULL,
    parent_id       uuid REFERENCES issues(id) ON DELETE SET NULL,
    story_points    numeric(6,2),
    estimate        numeric(10,2),
    start_date      date,
    due_date        date,
    environment     text,
    position        double precision NOT NULL DEFAULT 1000,
    in_backlog      boolean NOT NULL DEFAULT true,
    completed_at    timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    deleted_at      timestamptz
);
CREATE UNIQUE INDEX issues_project_number_uidx ON issues (project_id, number);
CREATE UNIQUE INDEX issues_key_uidx ON issues (key);
CREATE INDEX issues_project_status_pos_idx ON issues (project_id, status_id, position) WHERE deleted_at IS NULL;
CREATE INDEX issues_project_sprint_idx ON issues (project_id, sprint_id) WHERE deleted_at IS NULL;
CREATE INDEX issues_project_assignee_idx ON issues (project_id, assignee_id) WHERE deleted_at IS NULL;
CREATE INDEX issues_project_priority_idx ON issues (project_id, priority) WHERE deleted_at IS NULL;
CREATE INDEX issues_project_updated_idx ON issues (project_id, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX issues_project_epic_idx ON issues (project_id, epic_id) WHERE deleted_at IS NULL;
CREATE INDEX issues_parent_idx ON issues (parent_id) WHERE deleted_at IS NULL;
CREATE INDEX issues_assignee_idx ON issues (assignee_id) WHERE deleted_at IS NULL;
CREATE INDEX issues_due_idx ON issues (due_date) WHERE deleted_at IS NULL;
CREATE INDEX issues_search_idx ON issues USING gin (to_tsvector('english', coalesce(title,'') || ' ' || coalesce(description_text,'')));
CREATE INDEX issues_title_trgm_idx ON issues USING gin (title gin_trgm_ops);
CREATE INDEX issues_key_trgm_idx ON issues USING gin (key gin_trgm_ops);

CREATE TABLE issue_labels (
    issue_id uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    label_id uuid NOT NULL REFERENCES project_labels(id) ON DELETE CASCADE,
    PRIMARY KEY (issue_id, label_id)
);

CREATE TABLE issue_assignees (
    issue_id uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (issue_id, user_id)
);

CREATE TABLE issue_watchers (
    issue_id uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (issue_id, user_id)
);

CREATE TABLE issue_links (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id         uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    linked_issue_id  uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    relation         text NOT NULL CHECK (relation IN
                     ('blocks','blocked_by','relates_to','duplicates','duplicated_by','parent','child')),
    created_by       uuid REFERENCES users(id),
    created_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (issue_id, linked_issue_id, relation)
);

CREATE TABLE issue_comments (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id   uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    author_id  uuid NOT NULL REFERENCES users(id),
    body       text NOT NULL,
    edited_at  timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz
);
CREATE INDEX issue_comments_issue_idx ON issue_comments (issue_id, created_at);

CREATE TABLE files (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id      uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id        uuid REFERENCES projects(id) ON DELETE CASCADE,
    object_key        text NOT NULL UNIQUE,
    original_filename text NOT NULL,
    mime_type         text NOT NULL,
    size_bytes        bigint NOT NULL,
    uploader_id       uuid REFERENCES users(id),
    entity_type       text,        -- issue | wiki_page | comment
    entity_id         uuid,
    uploaded          boolean NOT NULL DEFAULT false,
    created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX files_entity_idx ON files (entity_type, entity_id);

CREATE TABLE issue_attachments (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id   uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    file_id    uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    created_by uuid REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (issue_id, file_id)
);

CREATE TABLE sprint_issues (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sprint_id          uuid NOT NULL REFERENCES sprints(id) ON DELETE CASCADE,
    issue_id           uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    added_at           timestamptz NOT NULL DEFAULT now(),
    added_after_start  boolean NOT NULL DEFAULT false,
    committed_points   numeric(6,2),
    UNIQUE (sprint_id, issue_id)
);
CREATE INDEX sprint_issues_issue_idx ON sprint_issues (issue_id);

-- ============================================================ wiki
CREATE TABLE wiki_pages (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id   uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id     uuid REFERENCES projects(id) ON DELETE CASCADE,
    parent_id      uuid REFERENCES wiki_pages(id) ON DELETE CASCADE,
    title          text NOT NULL,
    icon           text,
    body           text,
    body_text      text,
    position       double precision NOT NULL DEFAULT 1000,
    author_id      uuid REFERENCES users(id),
    last_editor_id uuid REFERENCES users(id),
    is_published   boolean NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    deleted_at     timestamptz
);
CREATE INDEX wiki_pages_project_idx ON wiki_pages (project_id, parent_id, position) WHERE deleted_at IS NULL;
CREATE INDEX wiki_pages_workspace_idx ON wiki_pages (workspace_id, project_id) WHERE deleted_at IS NULL;
CREATE INDEX wiki_pages_search_idx ON wiki_pages USING gin (to_tsvector('english', coalesce(title,'') || ' ' || coalesce(body_text,'')));

-- ============================================================ notifications
CREATE TABLE notifications (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    workspace_id uuid REFERENCES workspaces(id) ON DELETE CASCADE,
    type         text NOT NULL,
    title        text NOT NULL,
    body         text,
    entity_type  text,
    entity_id    uuid,
    actor_id     uuid REFERENCES users(id),
    read_at      timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, read_at, created_at DESC);

CREATE TABLE notification_preferences (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type text NOT NULL,
    in_app     boolean NOT NULL DEFAULT true,
    email      boolean NOT NULL DEFAULT false,
    UNIQUE (user_id, event_type)
);

CREATE TABLE notification_deliveries (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    provider        text NOT NULL,
    status          text NOT NULL DEFAULT 'pending',
    error           text,
    sent_at         timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);

-- ============================================================ activity / jobs
CREATE TABLE activity_events (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id   uuid REFERENCES projects(id) ON DELETE CASCADE,
    issue_id     uuid REFERENCES issues(id) ON DELETE CASCADE,
    actor_id     uuid REFERENCES users(id),
    event_type   text NOT NULL,
    field        text,
    old_value    text,
    new_value    text,
    metadata     jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_workspace_idx ON activity_events (workspace_id, created_at DESC);
CREATE INDEX activity_issue_idx ON activity_events (issue_id, created_at DESC);
CREATE INDEX activity_project_idx ON activity_events (project_id, created_at DESC);

CREATE TABLE outbox_events (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_type text NOT NULL,
    aggregate_id   uuid,
    event_type     text NOT NULL,
    payload        jsonb NOT NULL DEFAULT '{}'::jsonb,
    attempts       integer NOT NULL DEFAULT 0,
    available_at   timestamptz NOT NULL DEFAULT now(),
    processed_at   timestamptz,
    last_error     text,
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_pending_idx ON outbox_events (available_at) WHERE processed_at IS NULL;

CREATE TABLE jobs (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind         text NOT NULL,
    payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
    status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
    run_at       timestamptz NOT NULL DEFAULT now(),
    attempts     integer NOT NULL DEFAULT 0,
    max_attempts integer NOT NULL DEFAULT 5,
    locked_at    timestamptz,
    locked_by    text,
    last_error   text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    finished_at  timestamptz
);
CREATE INDEX jobs_pending_idx ON jobs (run_at) WHERE status = 'queued';

-- ============================================================ integrations
CREATE TABLE code_integrations (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    provider     text NOT NULL CHECK (provider IN ('github','gitlab')),
    status       text NOT NULL DEFAULT 'connected',
    install_id   text,
    external_url text,
    config       jsonb NOT NULL DEFAULT '{}'::jsonb,   -- non-secret: base_url, account login, etc.
    secrets_enc  bytea,                                  -- encrypted tokens/private keys
    created_by   uuid REFERENCES users(id),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, provider)
);

CREATE TABLE external_repositories (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id   uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    integration_id uuid NOT NULL REFERENCES code_integrations(id) ON DELETE CASCADE,
    provider       text NOT NULL,
    external_id    text NOT NULL,
    full_name      text NOT NULL,
    url            text,
    default_branch text,
    project_id     uuid REFERENCES projects(id) ON DELETE SET NULL,
    metadata       jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider, external_id)
);
CREATE INDEX external_repos_workspace_idx ON external_repositories (workspace_id);

CREATE TABLE external_code_items (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    repository_id    uuid NOT NULL REFERENCES external_repositories(id) ON DELETE CASCADE,
    provider         text NOT NULL,
    external_id      text NOT NULL,
    number           integer NOT NULL,
    kind             text NOT NULL CHECK (kind IN ('pull_request','merge_request')),
    state            text NOT NULL CHECK (state IN ('draft','open','merged','closed')),
    is_draft         boolean NOT NULL DEFAULT false,
    title            text NOT NULL,
    url              text,
    author_name      text,
    author_avatar    text,
    source_branch    text,
    base_branch      text,
    opened_at        timestamptz,
    updated_at       timestamptz,
    merged_at        timestamptz,
    closed_at        timestamptz,
    raw_payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider, repository_id, external_id)
);
CREATE INDEX external_code_items_provider_ext_idx ON external_code_items (provider, external_id);
CREATE INDEX external_code_items_repo_idx ON external_code_items (repository_id, number DESC);

CREATE TABLE issue_code_links (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id            uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    external_code_item_id uuid NOT NULL REFERENCES external_code_items(id) ON DELETE CASCADE,
    created_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (issue_id, external_code_item_id)
);
CREATE INDEX issue_code_links_issue_idx ON issue_code_links (issue_id);

CREATE TABLE external_code_events (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    external_code_item_id uuid NOT NULL REFERENCES external_code_items(id) ON DELETE CASCADE,
    event_type           text NOT NULL,
    payload              jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE webhook_deliveries (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider             text NOT NULL,
    external_delivery_id text,
    event_type           text,
    received_at          timestamptz NOT NULL DEFAULT now(),
    signature_valid      boolean NOT NULL DEFAULT false,
    processing_status    text NOT NULL DEFAULT 'received'
                         CHECK (processing_status IN ('received','processing','processed','failed','ignored')),
    attempts             integer NOT NULL DEFAULT 0,
    payload_json         jsonb NOT NULL DEFAULT '{}'::jsonb,
    error_message        text,
    processed_at         timestamptz
);
CREATE INDEX webhook_deliveries_provider_idx ON webhook_deliveries (provider, received_at DESC);
CREATE UNIQUE INDEX webhook_deliveries_dedup_uidx
    ON webhook_deliveries (provider, external_delivery_id) WHERE external_delivery_id IS NOT NULL;

CREATE TABLE integration_status_mappings (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id     uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    provider       text NOT NULL,
    external_state text NOT NULL,      -- draft | open | merged | closed
    status_id      uuid NOT NULL REFERENCES project_statuses(id) ON DELETE CASCADE,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, provider, external_state)
);

-- ============================================================ GORM timestamp alignment
-- GORM models embed CreatedAt/UpdatedAt. Add the columns these tables are missing.
ALTER TABLE sessions                  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE password_resets           ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE workspace_invites         ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE team_members              ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE project_members           ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE project_labels            ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE sprint_metric_snapshots   ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE issue_links               ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE files                     ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE issue_attachments         ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE sprint_issues             ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE sprint_issues             ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE notifications             ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE notification_preferences  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE notification_preferences  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE notification_deliveries   ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE activity_events           ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE outbox_events             ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE jobs                      ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE external_repositories     ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE issue_code_links          ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE external_code_events      ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE webhook_deliveries        ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
