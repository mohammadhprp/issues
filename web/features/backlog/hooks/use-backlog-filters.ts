"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import {
  EMPTY_FILTERS,
  countActiveFilters,
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  type IssueFilters,
} from "@/features/board/lib/filters";

export type BacklogView = "list" | "planning";

export const BACKLOG_SORTS = [
  { value: "position", label: "Manual order" },
  { value: "-priority", label: "Priority" },
  { value: "-updated_at", label: "Last updated" },
  { value: "-created_at", label: "Recently created" },
  { value: "key", label: "Issue key" },
] as const;

export const DEFAULT_BACKLOG_SORT = "position";

export interface UseBacklogFiltersResult {
  filters: IssueFilters;
  activeCount: number;
  hasFilters: boolean;
  setFilter: (patch: Partial<IssueFilters>) => void;
  clearFilters: () => void;

  view: BacklogView;
  setView: (view: BacklogView) => void;

  groupByEpic: boolean;
  setGroupByEpic: (value: boolean) => void;

  sort: string;
  setSort: (value: string) => void;

  /** Sprint selected in the right pane of Sprint Planning. */
  planningSprintId: string | null;
  setPlanningSprintId: (sprintId: string | null) => void;

  issueKey: string | null;
  openIssue: (issueKey: string) => void;
  closeIssue: () => void;
}

/** Backlog URL state: filters, view mode, grouping, sort and issue preview. */
export function useBacklogFilters(): UseBacklogFiltersResult {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = React.useMemo(
    () => filtersFromParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  const view: BacklogView =
    searchParams.get("view") === "planning" ? "planning" : "list";
  const groupByEpic = searchParams.get("group") === "1";
  const sort = searchParams.get("sort") ?? DEFAULT_BACKLOG_SORT;
  const planningSprintId = searchParams.get("planSprint");
  const issueKey = searchParams.get("issue");

  const commit = React.useCallback(
    (overrides: Record<string, string | null>) => {
      const params = new URLSearchParams(filtersToParams(filters));
      if (view === "planning") params.set("view", "planning");
      if (groupByEpic) params.set("group", "1");
      if (sort !== DEFAULT_BACKLOG_SORT) params.set("sort", sort);
      if (planningSprintId) params.set("planSprint", planningSprintId);
      if (issueKey) params.set("issue", issueKey);

      for (const [key, value] of Object.entries(overrides)) {
        if (value === null || value === "") params.delete(key);
        else params.set(key, value);
      }

      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [filters, view, groupByEpic, sort, planningSprintId, issueKey, pathname, router],
  );

  return {
    filters,
    activeCount: countActiveFilters(filters),
    hasFilters: hasActiveFilters(filters),
    setFilter: (patch) => {
      const next = { ...filters, ...patch };
      const overrides: Record<string, string | null> = {};
      for (const [key, value] of Object.entries(filtersToParams(next))) {
        overrides[key] = value;
      }
      for (const key of Object.keys(EMPTY_FILTERS)) {
        if (!(key in overrides)) overrides[key] = null;
      }
      commit(overrides);
    },
    clearFilters: () => {
      const overrides: Record<string, string | null> = {};
      for (const key of Object.keys(EMPTY_FILTERS)) overrides[key] = null;
      commit(overrides);
    },
    view,
    setView: (next) => commit({ view: next === "planning" ? "planning" : null }),
    groupByEpic,
    setGroupByEpic: (value) => commit({ group: value ? "1" : null }),
    sort,
    setSort: (value) =>
      commit({ sort: value === DEFAULT_BACKLOG_SORT ? null : value }),
    planningSprintId,
    setPlanningSprintId: (sprintId) => commit({ planSprint: sprintId }),
    issueKey,
    openIssue: (key) => commit({ issue: key }),
    closeIssue: () => commit({ issue: null }),
  };
}
