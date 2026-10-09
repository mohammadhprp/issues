import type { DistributionBucket, ID } from "./common";
import type { Sprint } from "./sprint";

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

export interface EpicProgress {
  id: ID;
  key: string;
  title: string;
  progress: number;
  open: number;
  closed: number;
}
