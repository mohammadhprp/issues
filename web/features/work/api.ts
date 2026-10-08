import { api } from "@/lib/api/client";
import type { ID, IssueSummary, Paginated } from "@/types";

import type { WorkspaceIssueQuery } from "./types";

/**
 * Cross-project issue reads. The API has no workspace-wide issues endpoint, so
 * My Work and the workspace home fan out one request per project and merge the
 * results client-side. Multi-value filters are sent comma-separated (the API
 * client joins arrays) and match `GET /projects/{id}/issues`.
 */
export function listProjectIssues(
  projectId: ID,
  query: WorkspaceIssueQuery,
  signal?: AbortSignal,
): Promise<Paginated<IssueSummary>> {
  return api.get<Paginated<IssueSummary>>(`/projects/${projectId}/issues`, {
    query: {
      status: query.status,
      priority: query.priority,
      assignee: query.assignee,
      reporter: query.reporter,
      type: query.type,
      sprint: query.sprint,
      due: query.due,
      q: query.q,
      sort: query.sort,
      limit: query.limit,
    },
    signal,
  });
}
