import { api } from "@/lib/api/client";
import type { DistributionBucket, ID, Sprint, SprintStatus } from "@/types";

/**
 * Sprint API surface. Every call the sprints feature makes lives here so the
 * feature stays independently testable and the shared `lib/api` modules are not
 * touched (see spec §11, §12 and docs/api/api-contract.md).
 */

/** One day of the sprint burndown series (`GET /sprints/:id/burndown`). */
export interface SprintBurndownPoint {
  /** `YYYY-MM-DD`. */
  date: string;
  /** Story points still open on that day. */
  remaining: number;
  /** Story points completed by that day. */
  completed: number;
  /** The straight-line ideal remaining (committed → 0). */
  ideal: number;
}

export interface SprintBurndown {
  points: SprintBurndownPoint[];
}

/** Sprint header embedded in the sprint report. */
export interface SprintReportSprint {
  id: ID;
  project_id: ID;
  name: string;
  goal: string | null;
  start_date: string | null;
  end_date: string | null;
  status: SprintStatus;
  started_at: string | null;
  completed_at: string | null;
}

/**
 * Sprint report payload (`GET /projects/:id/reports/sprints/:sprintId`).
 * We reuse these widgets on the sprint detail page rather than duplicating the
 * project reports page (owned elsewhere).
 */
export interface SprintReport {
  sprint: SprintReportSprint;
  committed_points: number;
  completed_points: number;
  carried_over: number;
  scope_added: number;
  scope_removed: number;
  issues_completed: number;
  issues_carried_over: number;
  burndown: SprintBurndownPoint[];
  by_assignee: DistributionBucket[];
  by_status: DistributionBucket[];
}

export interface CreateSprintInput {
  name: string;
  goal?: string;
  start_date?: string | null;
  end_date?: string | null;
}

export interface UpdateSprintInput {
  name?: string;
  goal?: string;
  start_date?: string;
  end_date?: string;
}

export interface StartSprintInput {
  start_date: string;
  end_date: string;
}

/** `move_unfinished_to` accepts the contract's three shapes. */
export type CompleteSprintDestination =
  | "backlog"
  | "next_sprint"
  | `sprint:${string}`;

export interface CompleteSprintResult {
  sprint: Sprint;
  moved_to: string;
  moved_issues: number;
  destination_sprint_id?: string;
}

export async function listSprints(
  projectId: ID,
  signal?: AbortSignal,
): Promise<Sprint[]> {
  const res = await api.get<{ data: Sprint[] }>(
    `/projects/${projectId}/sprints`,
    { signal },
  );
  return res.data;
}

export function getSprint(sprintId: ID, signal?: AbortSignal): Promise<Sprint> {
  return api.get<Sprint>(`/sprints/${sprintId}`, { signal });
}

export function createSprint(
  projectId: ID,
  input: CreateSprintInput,
): Promise<Sprint> {
  return api.post<Sprint>(`/projects/${projectId}/sprints`, input);
}

export function updateSprint(
  sprintId: ID,
  input: UpdateSprintInput,
): Promise<Sprint> {
  return api.patch<Sprint>(`/sprints/${sprintId}`, input);
}

export function startSprint(
  sprintId: ID,
  input: StartSprintInput,
): Promise<Sprint> {
  return api.post<Sprint>(`/sprints/${sprintId}/start`, input);
}

export function completeSprint(
  sprintId: ID,
  moveUnfinishedTo: CompleteSprintDestination,
): Promise<CompleteSprintResult> {
  return api.post<CompleteSprintResult>(`/sprints/${sprintId}/complete`, {
    move_unfinished_to: moveUnfinishedTo,
  });
}

export function addIssuesToSprint(
  sprintId: ID,
  issueIds: ID[],
): Promise<Sprint> {
  return api.post<Sprint>(`/sprints/${sprintId}/issues`, {
    issue_ids: issueIds,
  });
}

export function removeIssueFromSprint(
  sprintId: ID,
  issueId: ID,
): Promise<void> {
  return api.delete<void>(`/sprints/${sprintId}/issues/${issueId}`);
}

export function getSprintBurndown(
  sprintId: ID,
  signal?: AbortSignal,
): Promise<SprintBurndown> {
  return api.get<SprintBurndown>(`/sprints/${sprintId}/burndown`, { signal });
}

export function getSprintReport(
  projectId: ID,
  sprintId: ID,
  signal?: AbortSignal,
): Promise<SprintReport> {
  return api.get<SprintReport>(
    `/projects/${projectId}/reports/sprints/${sprintId}`,
    { signal },
  );
}
