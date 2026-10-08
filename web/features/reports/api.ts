import {
  API_BASE_URL,
  API_PREFIX,
  ApiError,
  api,
  buildQueryString,
  type QueryValue,
} from "@/lib/api/client";
import type {
  DistributionBucket,
  ID,
  Sprint,
  SprintStatus,
} from "@/types";

/**
 * Reports API surface (spec §12, §44, §58 and docs/api/api-contract.md).
 *
 * Every reports call lives here so the feature stays independently testable and
 * the shared `lib/api` modules are not touched. Shapes mirror the live backend
 * responses, which are a superset of the documented contract.
 */

/** Supported date-range presets. `custom` additionally carries `from`/`to`. */
export type ReportRangeKey = "7d" | "30d" | "90d" | "quarter" | "custom";

export interface ReportRange {
  key: ReportRangeKey;
  /** `YYYY-MM-DD` — only meaningful for the `custom` preset. */
  from?: string;
  to?: string;
}

export type ReportDistributionBucket = DistributionBucket;

/** Epic row as returned by the project overview and epics report. */
export interface ReportEpic {
  id: ID;
  key: string;
  title: string;
  /** Fraction in `[0, 1]`. */
  progress: number;
  open: number;
  closed: number;
  /** Only present on `GET /projects/:id/reports/epics`. */
  total?: number;
  story_points?: number;
  story_points_completed?: number;
}

export interface WorkspaceProjectSummary {
  id: ID;
  name: string;
  key: string;
  open: number;
  completed: number;
  overdue: number;
}

/** `GET /workspaces/:id/reports/overview`. */
export interface WorkspaceReportOverview {
  open_issues: number;
  completed_issues: number;
  overdue_issues: number;
  active_sprints: number;
  story_points_completed: number;
  projects: WorkspaceProjectSummary[];
}

/** `GET /projects/:id/reports/overview`. */
export interface ProjectReportOverview {
  open_issues: number;
  completed_issues: number;
  overdue_issues: number;
  active_sprint: Sprint | null;
  story_points_completed: number;
  avg_cycle_time_hours: number | null;
  by_status: ReportDistributionBucket[];
  by_priority: ReportDistributionBucket[];
  by_type: ReportDistributionBucket[];
  by_assignee: ReportDistributionBucket[];
  epics: ReportEpic[];
}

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

export interface ReportBurndownPoint {
  /** `YYYY-MM-DD`. */
  date: string;
  remaining: number;
  completed: number;
  ideal: number;
}

/** `GET /projects/:id/reports/sprints/:sprintId`. */
export interface SprintReport {
  sprint: SprintReportSprint;
  committed_points: number;
  completed_points: number;
  carried_over: number;
  scope_added: number;
  scope_removed: number;
  issues_completed: number;
  issues_carried_over: number;
  burndown: ReportBurndownPoint[];
  by_assignee: ReportDistributionBucket[];
  by_status: ReportDistributionBucket[];
}

export interface TeamMemberReport {
  user_id: ID;
  name: string;
  avatar_url: string | null;
  assigned: number;
  completed: number;
  open: number;
  overdue: number;
  story_points_completed: number;
  avg_cycle_time_hours: number | null;
}

/** `GET /projects/:id/reports/team`. */
export interface TeamReport {
  members: TeamMemberReport[];
}

/** `GET /projects/:id/reports/epics`. */
export interface EpicsReport {
  epics: ReportEpic[];
}

/** Project sprints, used for active-sprint and velocity/delivery trends. */
export async function listReportSprints(
  projectId: ID,
  signal?: AbortSignal,
): Promise<Sprint[]> {
  const res = await api.get<{ data: Sprint[] }>(
    `/projects/${projectId}/sprints`,
    { signal },
  );
  return res.data;
}

export function getWorkspaceReportOverview(
  workspaceId: ID,
  query: Record<string, QueryValue>,
  signal?: AbortSignal,
): Promise<WorkspaceReportOverview> {
  return api.get<WorkspaceReportOverview>(
    `/workspaces/${workspaceId}/reports/overview`,
    { query, signal },
  );
}

export function getProjectReportOverview(
  projectId: ID,
  query: Record<string, QueryValue>,
  signal?: AbortSignal,
): Promise<ProjectReportOverview> {
  return api.get<ProjectReportOverview>(
    `/projects/${projectId}/reports/overview`,
    { query, signal },
  );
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

export function getTeamReport(
  projectId: ID,
  query: Record<string, QueryValue>,
  signal?: AbortSignal,
): Promise<TeamReport> {
  return api.get<TeamReport>(`/projects/${projectId}/reports/team`, {
    query,
    signal,
  });
}

export function getEpicsReport(
  projectId: ID,
  query: Record<string, QueryValue>,
  signal?: AbortSignal,
): Promise<EpicsReport> {
  return api.get<EpicsReport>(`/projects/${projectId}/reports/epics`, {
    query,
    signal,
  });
}

export interface CsvExportRequest {
  /** API path relative to `/api/v1`, e.g. `/projects/:id/reports/overview`. */
  path: string;
  query?: Record<string, QueryValue>;
  /** Suggested download filename. */
  filename: string;
}

/** Absolute URL for a CSV export, including `format=csv`. */
export function buildCsvUrl(
  path: string,
  query?: Record<string, QueryValue>,
): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const merged: Record<string, QueryValue> = { ...query, format: "csv" };
  return `${API_BASE_URL}${API_PREFIX}${normalizedPath}${buildQueryString(merged)}`;
}

/**
 * Download a report as CSV. Uses the shared fetch with `credentials: "include"`
 * so the session cookie is sent, then streams the `text/csv` body to a blob and
 * triggers a client-side download (spec §12 Export).
 */
export async function downloadCsv({
  path,
  query,
  filename,
}: CsvExportRequest): Promise<void> {
  let response: Response;
  try {
    response = await fetch(buildCsvUrl(path, query), {
      credentials: "include",
      headers: { Accept: "text/csv" },
    });
  } catch {
    throw new ApiError(
      "Unable to reach the server. Check your connection and try again.",
      { code: "network_error", status: 0 },
    );
  }

  if (!response.ok) {
    throw new ApiError(`Export failed with status ${response.status}`, {
      code: `http_${response.status}`,
      status: response.status,
    });
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
