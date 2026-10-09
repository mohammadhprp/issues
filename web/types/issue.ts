import type { ID, ISODate, ISODateTime } from "./common";
import type { Label, ProjectStatus } from "./project";
import type { User } from "./user";

export type IssueType = "epic" | "story" | "task" | "bug" | "subtask";

export type Priority = "urgent" | "high" | "medium" | "low";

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
