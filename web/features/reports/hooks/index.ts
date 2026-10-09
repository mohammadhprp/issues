"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { listIssues } from "@/lib/api/issues";
import type { ID, IssueSummary, Sprint } from "@/types";

import {
  getEpicsReport,
  getProjectReportOverview,
  getSprintReport,
  getTeamReport,
  getWorkspaceReportOverview,
  listReportSprints,
  type ReportRange,
} from "../api";
import { defaultCustomRange, rangeCacheKey, rangeFromParams, rangeQuery } from "../lib";

/**
 * Query keys owned by the reports feature. Kept local (rather than in the shared
 * `lib/query/keys.ts`, which is frozen) but namespaced under `reports` so they
 * are easy to invalidate.
 */
export const reportKeys = {
  workspaceOverview: (workspaceId: string, range: string) =>
    ["reports", "workspace", workspaceId, range] as const,
  projectOverview: (projectId: string, range: string) =>
    ["reports", "project", projectId, range] as const,
  sprint: (projectId: string, sprintId: string) =>
    ["reports", "sprint", projectId, sprintId] as const,
  team: (projectId: string, range: string) =>
    ["reports", "team", projectId, range] as const,
  epics: (projectId: string, range: string) =>
    ["reports", "epics", projectId, range] as const,
  sprints: (projectId: string) => ["reports", "sprints", projectId] as const,
  highPriorityBugs: (projectId: string) =>
    ["reports", "bugs", projectId] as const,
};

const OVERVIEW_STALE_TIME = 60_000;
const TREND_STALE_TIME = 60_000;

/** Workspace roll-up across all projects. */
export function useWorkspaceReportOverview(
  workspaceId: ID | null | undefined,
  range: ReportRange,
) {
  const query = rangeQuery(range);
  return useQuery({
    queryKey: reportKeys.workspaceOverview(
      workspaceId ?? "none",
      rangeCacheKey(range),
    ),
    queryFn: ({ signal }) =>
      getWorkspaceReportOverview(workspaceId as ID, query, signal),
    enabled: Boolean(workspaceId),
    staleTime: OVERVIEW_STALE_TIME,
  });
}

/** Project roll-up: counts, cycle time, distributions and epics. */
export function useProjectReportOverview(
  projectId: ID | null | undefined,
  range: ReportRange,
) {
  const query = rangeQuery(range);
  return useQuery({
    queryKey: reportKeys.projectOverview(
      projectId ?? "none",
      rangeCacheKey(range),
    ),
    queryFn: ({ signal }) =>
      getProjectReportOverview(projectId as ID, query, signal),
    enabled: Boolean(projectId),
    staleTime: OVERVIEW_STALE_TIME,
  });
}

/** Sprint report for a single sprint (points, scope, burndown, distributions). */
export function useSprintReport(
  projectId: ID | null | undefined,
  sprintId: ID | null | undefined,
) {
  return useQuery({
    queryKey: reportKeys.sprint(projectId ?? "none", sprintId ?? "none"),
    queryFn: ({ signal }) =>
      getSprintReport(projectId as ID, sprintId as ID, signal),
    enabled: Boolean(projectId && sprintId),
    staleTime: OVERVIEW_STALE_TIME,
  });
}

/** Per-member planning/visibility metrics. */
export function useTeamReport(
  projectId: ID | null | undefined,
  range: ReportRange,
) {
  const query = rangeQuery(range);
  return useQuery({
    queryKey: reportKeys.team(projectId ?? "none", rangeCacheKey(range)),
    queryFn: ({ signal }) => getTeamReport(projectId as ID, query, signal),
    enabled: Boolean(projectId),
    staleTime: OVERVIEW_STALE_TIME,
  });
}

/** Epic progress with story-point rollups. */
export function useEpicsReport(
  projectId: ID | null | undefined,
  range: ReportRange,
) {
  const query = rangeQuery(range);
  return useQuery({
    queryKey: reportKeys.epics(projectId ?? "none", rangeCacheKey(range)),
    queryFn: ({ signal }) => getEpicsReport(projectId as ID, query, signal),
    enabled: Boolean(projectId),
    staleTime: OVERVIEW_STALE_TIME,
  });
}

/** All sprints for a project — active sprint progress + velocity/delivery trends. */
export function useProjectSprints(projectId: ID | null | undefined) {
  return useQuery({
    queryKey: reportKeys.sprints(projectId ?? "none"),
    queryFn: ({ signal }) => listReportSprints(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: TREND_STALE_TIME,
  });
}

/**
 * High-priority unresolved bugs: type=bug, priority urgent/high, and not in a
 * terminal status. The API filters by a single priority, so we fetch bugs and
 * narrow client-side (spec §12 PO report).
 */
export function useHighPriorityBugs(projectId: ID | null | undefined) {
  return useQuery({
    queryKey: reportKeys.highPriorityBugs(projectId ?? "none"),
    queryFn: async ({ signal }): Promise<IssueSummary[]> => {
      const res = await listIssues(
        projectId as ID,
        { type: "bug", limit: 100 },
        signal,
      );
      return res.data.filter(
        (issue) =>
          (issue.priority === "urgent" || issue.priority === "high") &&
          !(issue.status?.category === "done" || issue.status?.category === "canceled"),
      );
    },
    enabled: Boolean(projectId),
    staleTime: OVERVIEW_STALE_TIME,
  });
}

export interface UseReportRangeResult {
  range: ReportRange;
  setRange: (range: ReportRange) => void;
}

/**
 * URL-driven date range (`?range=30d`, `?range=custom&from=&to=`). Keeps report
 * views shareable and reloadable (spec §12 Date filters).
 */
export function useReportRange(): UseReportRangeResult {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const range = React.useMemo(
    () => rangeFromParams(searchParams),
    [searchParams],
  );

  const setRange = React.useCallback(
    (next: ReportRange) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("range", next.key);
      if (next.key === "custom") {
        if (next.from) params.set("from", next.from);
        else params.delete("from");
        if (next.to) params.set("to", next.to);
        else params.delete("to");
      } else {
        params.delete("from");
        params.delete("to");
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return { range, setRange };
}

/** Resolve the selected sprint from `?sprint=`, falling back to a sensible default. */
export function useSprintSelection(sprints: Sprint[] | undefined): {
  sprintId: ID | null;
  selectSprint: (sprintId: ID) => void;
} {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paramId = searchParams.get("sprint");

  const fallback = React.useMemo<ID | null>(() => {
    if (!sprints || sprints.length === 0) return null;
    return (
      sprints.find((sprint) => sprint.status === "active")?.id ??
      sprints.find((sprint) => sprint.status === "completed")?.id ??
      sprints[0]?.id ??
      null
    );
  }, [sprints]);

  const sprintId = paramId ?? fallback;

  const selectSprint = React.useCallback(
    (nextId: ID) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("sprint", nextId);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return { sprintId, selectSprint };
}

/** Convenience re-export so views can seed the custom range on first use. */
export { defaultCustomRange };
