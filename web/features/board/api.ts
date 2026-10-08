import { api } from "@/lib/api/client";
import type { ID, ListResponse, Sprint } from "@/types";

export {
  getBoard,
  listIssues,
  setIssuePosition,
  setIssueStatus,
  updateIssue,
} from "@/lib/api/issues";
export type {
  IssueListFilters,
  SetIssuePositionInput,
  UpdateIssueInput,
} from "@/lib/api/issues";

/** Sprints for the project — used to label board cards and filter by sprint. */
export async function listProjectSprints(
  projectId: ID,
  signal?: AbortSignal,
): Promise<Sprint[]> {
  const res = await api.get<ListResponse<Sprint>>(
    `/projects/${projectId}/sprints`,
    { signal },
  );
  return res.data;
}
