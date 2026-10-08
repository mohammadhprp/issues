import type { ID, ISODate, IssueSummary, IssueType, Priority } from "@/types";

/** The four My Work views (spec §7.3). */
export type WorkTab = "assigned" | "created" | "watching" | "recent";

export interface WorkFilters {
  /** Project id; limits the query fan-out to a single project. */
  project?: ID;
  /** Status category (backlog/todo/in_progress/review/done/canceled). */
  status?: string;
  priority?: Priority[];
  /** Sprint id — only meaningful when a single project is selected. */
  sprint?: ID;
  type?: IssueType[];
  due?: "overdue" | "this_week";
  q?: string;
}

export type WorkViewMode = "table" | "list";

/** An issue summary annotated with its owning project (cross-project lists). */
export interface WorkspaceIssue extends IssueSummary {
  projectKey: string;
  projectName: string;
  projectIcon: string | null;
}

export interface WorkUrlState {
  tab: WorkTab;
  view: WorkViewMode;
  filters: WorkFilters;
}

/** Query passed to `GET /projects/{id}/issues` for one project. */
export interface WorkspaceIssueQuery {
  status?: string;
  priority?: Priority[];
  assignee?: string;
  reporter?: string;
  type?: IssueType[];
  sprint?: ID;
  due?: "overdue" | "this_week";
  q?: string;
  sort?: string;
  limit?: number;
}

export const DEFAULT_WORK_TAB: WorkTab = "assigned";
export const DEFAULT_WORK_VIEW: WorkViewMode = "table";

export interface WorkTabMeta {
  value: WorkTab;
  label: string;
  description: string;
}

export type { ID, ISODate };
