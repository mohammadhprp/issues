import { api } from "@/lib/api/client";
import type { ID, Issue, IssueSummary, ListResponse, Sprint } from "@/types";

export {
  bulkUpdateIssues,
  createIssue,
  deleteIssue,
  listIssues,
  updateIssue,
} from "@/lib/api/issues";
export type {
  BulkOperation,
  CreateIssueInput,
  IssueListFilters,
  UpdateIssueInput,
} from "@/lib/api/issues";

/** All sprints for a project (planned, active, completed). */
export async function listSprints(
  projectId: ID,
  signal?: AbortSignal,
): Promise<Sprint[]> {
  const res = await api.get<ListResponse<Sprint>>(
    `/projects/${projectId}/sprints`,
    { signal },
  );
  return res.data;
}

export function getSprint(sprintId: ID, signal?: AbortSignal): Promise<Sprint> {
  return api.get<Sprint>(`/sprints/${sprintId}`, { signal });
}

/** Move issues into a sprint (spec §9 drag-into-sprint / §11 planning). */
export function addIssuesToSprint(
  sprintId: ID,
  issueIds: ID[],
): Promise<Sprint> {
  return api.post<Sprint>(`/sprints/${sprintId}/issues`, { issue_ids: issueIds });
}

export function removeIssueFromSprint(
  sprintId: ID,
  issueId: ID,
): Promise<void> {
  return api.delete<void>(`/sprints/${sprintId}/issues/${issueId}`);
}

/** Re-exported for convenience so callers only import from this module. */
export type { Issue, IssueSummary };
