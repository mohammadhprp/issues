import { api } from "@/lib/api/client";
import type { ID, ListResponse, Member, Sprint } from "@/types";

import type { EpicsReport, ProjectOverview } from "./types";

/**
 * Project feature API calls that are not already covered by `@/lib/api`.
 * Per the ownership rules, new endpoints live in the feature that consumes
 * them rather than in the shared client.
 */

/** `GET /projects/{id}/reports/overview` — headline metrics + distributions. */
export function getProjectOverview(
  projectId: ID,
  signal?: AbortSignal,
): Promise<ProjectOverview> {
  return api.get<ProjectOverview>(`/projects/${projectId}/reports/overview`, {
    signal,
  });
}

/** `GET /projects/{id}/reports/epics` — epic rollups with story points. */
export function getProjectEpics(
  projectId: ID,
  signal?: AbortSignal,
): Promise<EpicsReport> {
  return api.get<EpicsReport>(`/projects/${projectId}/reports/epics`, { signal });
}

/** `GET /projects/{id}/sprints` — used for the overview + sprint filters. */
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

/** `GET /projects/{id}/members` — project membership with roles. */
export async function listProjectMembers(
  projectId: ID,
  signal?: AbortSignal,
): Promise<Member[]> {
  const res = await api.get<ListResponse<Member>>(
    `/projects/${projectId}/members`,
    { signal },
  );
  return res.data;
}

/** `DELETE /projects/{id}/members/{memberId}`. */
export function removeProjectMember(
  projectId: ID,
  memberId: ID,
): Promise<void> {
  return api.delete<void>(`/projects/${projectId}/members/${memberId}`);
}
