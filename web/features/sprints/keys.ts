import type { QueryClient } from "@tanstack/react-query";

import type { ID } from "@/types";

/**
 * Query keys owned by the sprints feature. The list key intentionally matches
 * `queryKeys.projects.sprints` so cross-feature invalidations stay coherent.
 *
 * Kept free of React/`use client` so issue, board and backlog mutations can
 * reuse the keys and invalidation helpers from here.
 */
export const sprintKeys = {
  /** Prefix covering every sprint-scoped cache (detail, issues, burndown, report). */
  all: ["sprints"] as const,
  list: (projectId: ID) => ["projects", projectId, "sprints"] as const,
  detail: (sprintId: ID) => ["sprints", sprintId] as const,
  burndown: (sprintId: ID) => ["sprints", sprintId, "burndown"] as const,
  report: (projectId: ID, sprintId: ID) =>
    ["sprints", sprintId, "report", projectId] as const,
  sprintIssues: (projectId: ID, sprintId: ID) =>
    ["sprints", sprintId, "issues", projectId] as const,
  candidates: (projectId: ID) => ["sprints", "candidates", projectId] as const,
};

/**
 * Mark every cache derived from one sprint — detail, member issues, burndown and
 * report — stale after its scope changes (an issue is created, moved or removed).
 * `detail` is a prefix of the other keys, so one invalidation covers them all.
 */
export function invalidateSprintScope(
  queryClient: QueryClient,
  sprintId: ID | null | undefined,
): void {
  if (!sprintId) return;
  void queryClient.invalidateQueries({ queryKey: sprintKeys.detail(sprintId) });
}

/** Mark a project's sprint list stale (its issue counters move with membership). */
export function invalidateSprintList(
  queryClient: QueryClient,
  projectId: ID | null | undefined,
): void {
  if (!projectId) return;
  void queryClient.invalidateQueries({ queryKey: sprintKeys.list(projectId) });
}
