import type { ID, ISODate, ISODateTime } from "./common";

export type SprintStatus = "planned" | "active" | "completed";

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
