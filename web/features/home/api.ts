import { api } from "@/lib/api/client";
import type { ID } from "@/types";

/**
 * The workspace report payload. This differs from the shared `WorkspaceOverview`
 * type (which mirrors the *project* report) — the workspace endpoint returns a
 * cross-project rollup with `active_sprints` and a `projects` breakdown.
 */
export interface WorkspaceReportProject {
  id: ID;
  name: string;
  key: string;
  open: number;
  completed: number;
  overdue: number;
}

export interface WorkspaceReport {
  open_issues: number;
  completed_issues: number;
  overdue_issues: number;
  active_sprints: number;
  story_points_completed: number;
  projects: WorkspaceReportProject[];
}

export function getWorkspaceReport(
  workspaceId: ID,
  signal?: AbortSignal,
): Promise<WorkspaceReport> {
  return api.get<WorkspaceReport>(`/workspaces/${workspaceId}/reports/overview`, {
    signal,
  });
}
