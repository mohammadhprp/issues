/**
 * Shared API types. These mirror the Go DTOs in `backend/internal/model` and
 * the shapes documented in `docs/api/api-contract.md`.
 */

export type ID = string;
/** RFC3339 UTC timestamp string. */
export type ISODateTime = string;
/** Calendar date (`YYYY-MM-DD`). */
export type ISODate = string;

export type WorkspaceRole = "owner" | "admin" | "member";
export type MemberStatus = "active" | "invited" | "suspended";

export type StatusCategory =
  | "backlog"
  | "todo"
  | "in_progress"
  | "review"
  | "done"
  | "canceled";

export type IssueType = "epic" | "story" | "task" | "bug" | "subtask";

export type Priority = "urgent" | "high" | "medium" | "low";

export type SprintStatus = "planned" | "active" | "completed";

export interface User {
  id: ID;
  email: string;
  name: string;
  avatar_url: string | null;
  timezone: string;
  is_super_admin: boolean;
  created_at: ISODateTime;
}

export interface UserSummary {
  id: ID;
  name: string;
  avatar_url: string | null;
}

export interface Workspace {
  id: ID;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  owner_id: ID;
  role: WorkspaceRole;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface Member {
  id: ID;
  user_id: ID;
  email: string;
  name: string;
  avatar_url: string | null;
  role: WorkspaceRole;
  status: MemberStatus;
  created_at: ISODateTime;
}

export interface Team {
  id: ID;
  workspace_id: ID;
  name: string;
  key: string;
  description: string | null;
  icon: string | null;
  lead_id: ID | null;
  member_count: number;
  created_at: ISODateTime;
}

export interface Project {
  id: ID;
  workspace_id: ID;
  name: string;
  key: string;
  description: string | null;
  icon: string | null;
  lead_id: ID | null;
  product_owner_id: ID | null;
  project_manager_id: ID | null;
  status: string;
  issue_count: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface ProjectStatus {
  id: ID;
  project_id: ID;
  name: string;
  category: StatusCategory;
  color: string;
  position: number;
  is_default: boolean;
  is_terminal: boolean;
}

export interface Label {
  id: ID;
  project_id: ID;
  name: string;
  color: string;
  description: string | null;
}

export interface Sprint {
  id: ID;
  project_id: ID;
  name: string;
  goal: string | null;
  start_date: ISODate | null;
  end_date: ISODate | null;
  status: SprintStatus;
  created_by: ID | null;
  started_at: ISODateTime | null;
  completed_at: ISODateTime | null;
  issue_count: number;
  completed_count: number;
  story_points_committed: number;
  story_points_completed: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface IssueSummary {
  id: ID;
  key: string;
  number: number;
  project_id: ID;
  title: string;
  type: IssueType;
  status: ProjectStatus;
  priority: Priority;
  assignee: User | null;
  reporter: User | null;
  sprint_id: ID | null;
  epic_id: ID | null;
  parent_id: ID | null;
  story_points: number | null;
  due_date: ISODate | null;
  labels: Label[];
  subtask_total: number;
  subtask_done: number;
  code_links_count: number;
  completed_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface IssueLink {
  id: ID;
  relation: string;
  issue: IssueSummary;
}

export interface Attachment {
  id: ID;
  filename: string;
  mime_type: string;
  size_bytes: number;
  url: string;
  uploaded_by: User | null;
  created_at: ISODateTime;
}

export interface CodeLink {
  id: ID;
  provider: "github" | "gitlab";
  kind: "pull_request" | "merge_request";
  state: "draft" | "open" | "merged" | "closed";
  is_draft: boolean;
  number: number;
  title: string;
  url: string;
  author_name: string | null;
  author_avatar: string | null;
  source_branch: string | null;
  base_branch: string | null;
  repository: string;
  opened_at: ISODateTime | null;
  updated_at: ISODateTime | null;
  merged_at: ISODateTime | null;
  closed_at: ISODateTime | null;
}

export interface Issue extends IssueSummary {
  description: string | null;
  environment: string | null;
  start_date: ISODate | null;
  estimate: number | null;
  watchers: User[];
  links: IssueLink[];
  attachments: Attachment[];
  code_links: CodeLink[];
}

export interface IssueComment {
  id: ID;
  issue_id: ID;
  author: User | null;
  body: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  edited: boolean;
}

export interface WikiPageSummary {
  id: ID;
  workspace_id: ID;
  project_id: ID | null;
  title: string;
  icon: string | null;
  parent_id: ID | null;
  position: number;
  is_published: boolean;
  author: UserSummary | null;
  updated_at: ISODateTime;
}

export interface WikiPage extends WikiPageSummary {
  body: string | null;
  last_editor: UserSummary | null;
  children: WikiPageSummary[];
}

export type NotificationType =
  | "issue_assigned"
  | "issue_comment"
  | "issue_mentioned"
  | "issue_status_changed"
  | "sprint_started"
  | "sprint_completed"
  | "issue_high_priority"
  | "code_link_opened"
  | "code_link_merged";

export interface AppNotification {
  id: ID;
  type: NotificationType | string;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: ID | null;
  actor: User | null;
  read_at: ISODateTime | null;
  created_at: ISODateTime;
}

export interface ActivityEvent {
  id: ID;
  event_type: string;
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  metadata: Record<string, unknown> | null;
  actor: User | null;
  issue_id: ID | null;
  created_at: ISODateTime;
}

export interface Board {
  statuses: ProjectStatus[];
  issues: Record<ID, IssueSummary[]>;
}

export interface Paginated<T> {
  data: T[];
  next_cursor: string | null;
}

export interface ListResponse<T> {
  data: T[];
}

/** Aggregate overview returned by the report endpoints (subset we render). */
export interface WorkspaceOverview {
  open_issues: number;
  completed_issues: number;
  overdue_issues: number;
  active_sprint: Sprint | null;
  story_points_completed: number;
  avg_cycle_time_hours: number | null;
  by_status: DistributionBucket[];
  by_priority: DistributionBucket[];
  by_type: DistributionBucket[];
  by_assignee: DistributionBucket[];
  epics: EpicProgress[];
}

export interface DistributionBucket {
  key: string;
  label: string;
  count: number;
}

export interface EpicProgress {
  id: ID;
  key: string;
  title: string;
  progress: number;
  open: number;
  closed: number;
}

export interface SessionPayload {
  user: User;
  workspaces: Workspace[];
}
