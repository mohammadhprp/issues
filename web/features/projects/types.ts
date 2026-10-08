import type {
  DistributionBucket,
  EpicProgress,
  ID,
  ISODateTime,
  WorkspaceOverview,
} from "@/types";

/**
 * The project overview report shares its shape with the workspace overview
 * type in `@/types` (active sprint + distributions + epics). Aliasing keeps the
 * intent obvious at call sites.
 */
export type ProjectOverview = WorkspaceOverview;

/** One epic rollup from `GET /projects/{id}/reports/epics`. */
export interface EpicReport {
  id: ID;
  key: string;
  title: string;
  open: number;
  closed: number;
  total: number;
  progress: number;
  story_points: number;
  story_points_completed: number;
}

export interface EpicsReport {
  epics: EpicReport[];
}

/** The sprint header embedded in the project overview report. */
export interface ProjectSprintRef {
  id: ID;
  project_id: ID;
  name: string;
  goal: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  started_at: ISODateTime | null;
  completed_at: ISODateTime | null;
}

export type { DistributionBucket, EpicProgress };
