import type { ID, ISODateTime } from "./common";

export type StatusCategory =
  | "backlog"
  | "todo"
  | "in_progress"
  | "review"
  | "done"
  | "canceled";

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
