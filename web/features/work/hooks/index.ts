"use client";

import { useQueries } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import type { IssueType, Priority, Project } from "@/types";

import { listProjectIssues } from "../api";
import {
  annotateIssues,
  buildProjectFilters,
  dedupeIssues,
  isOpen,
  sortIssues,
} from "../lib";
import {
  DEFAULT_WORK_TAB,
  DEFAULT_WORK_VIEW,
  type WorkFilters,
  type WorkTab,
  type WorkUrlState,
  type WorkViewMode,
  type WorkspaceIssue,
} from "../types";

const PRIORITIES: Priority[] = ["urgent", "high", "medium", "low"];
const TYPES: IssueType[] = ["epic", "story", "task", "bug", "subtask"];
const TABS: WorkTab[] = ["assigned", "created", "watching", "recent"];

export interface UseWorkspaceIssuesResult {
  issues: WorkspaceIssue[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
  /** True for views the API cannot back yet (e.g. Watching). */
  unsupported: boolean;
}

/**
 * Fan out one issues query per project and merge the results. Watching has no
 * server filter, so it short-circuits to an explicit, honest empty state.
 */
export function useWorkspaceIssues(
  projects: Project[],
  tab: WorkTab,
  filters: WorkFilters,
  options?: { limit?: number; openOnly?: boolean },
): UseWorkspaceIssuesResult {
  const limit = options?.limit ?? 100;
  const openOnly = options?.openOnly ?? false;
  const unsupported = tab === "watching";

  const activeProjects = React.useMemo(
    () => (filters.project ? projects.filter((p) => p.id === filters.project) : projects),
    [projects, filters.project],
  );

  const queries = useQueries({
    queries: activeProjects.map((project) => ({
      queryKey: ["workspace-issues", tab, project.id, filters, limit],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        listProjectIssues(project.id, buildProjectFilters(tab, filters, limit), signal),
      enabled: !unsupported && activeProjects.length > 0,
      staleTime: 20_000,
    })),
  });

  const merged: WorkspaceIssue[] = [];
  if (!unsupported) {
    activeProjects.forEach((project, index) => {
      const data = queries[index]?.data;
      if (!data) return;
      merged.push(...annotateIssues(data.data, project));
    });
  }
  const sorted = sortIssues(dedupeIssues(merged));
  const issues = openOnly ? sorted.filter(isOpen) : sorted;

  const isLoading =
    !unsupported &&
    activeProjects.length > 0 &&
    queries.some((query) => query.isPending);
  const isError =
    !unsupported &&
    activeProjects.length > 0 &&
    queries.length > 0 &&
    queries.every((query) => query.isError);
  const error = queries.find((query) => query.isError)?.error ?? null;

  const refetch = () => {
    for (const query of queries) void query.refetch();
  };

  return { issues, isLoading, isError, error, refetch, unsupported };
}

// -------------------------------------------------------------- URL state --

function csv(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseState(params: URLSearchParams): WorkUrlState {
  const rawTab = params.get("tab") as WorkTab | null;
  const tab = rawTab && TABS.includes(rawTab) ? rawTab : DEFAULT_WORK_TAB;
  const view: WorkViewMode = params.get("view") === "list" ? "list" : DEFAULT_WORK_VIEW;
  const priority = csv(params.get("priority")).filter((value): value is Priority =>
    PRIORITIES.includes(value as Priority),
  );
  const type = csv(params.get("type")).filter((value): value is IssueType =>
    TYPES.includes(value as IssueType),
  );
  const due = params.get("due");
  return {
    tab,
    view,
    filters: {
      project: params.get("project") ?? undefined,
      status: params.get("status") ?? undefined,
      priority: priority.length ? priority : undefined,
      sprint: params.get("sprint") ?? undefined,
      type: type.length ? type : undefined,
      due: due === "overdue" || due === "this_week" ? due : undefined,
      q: params.get("q") ?? undefined,
    },
  };
}

function buildState(state: WorkUrlState): URLSearchParams {
  const params = new URLSearchParams();
  const { filters } = state;
  if (state.tab !== DEFAULT_WORK_TAB) params.set("tab", state.tab);
  if (state.view !== DEFAULT_WORK_VIEW) params.set("view", state.view);
  if (filters.project) params.set("project", filters.project);
  if (filters.status) params.set("status", filters.status);
  if (filters.priority?.length) params.set("priority", filters.priority.join(","));
  if (filters.sprint) params.set("sprint", filters.sprint);
  if (filters.type?.length) params.set("type", filters.type.join(","));
  if (filters.due) params.set("due", filters.due);
  if (filters.q) params.set("q", filters.q);
  return params;
}

const FILTER_KEYS: Array<keyof WorkFilters> = [
  "project",
  "status",
  "priority",
  "sprint",
  "type",
  "due",
];

/** My Work filter/tab/view state lives entirely in the URL (spec §37). */
export function useWorkUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const state = React.useMemo(
    () => parseState(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  const push = React.useCallback(
    (next: WorkUrlState, mode: "push" | "replace" = "replace") => {
      const query = buildState(next).toString();
      const url = query ? `${pathname}?${query}` : pathname;
      if (mode === "push") router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [pathname, router],
  );

  const setTab = React.useCallback(
    (tab: WorkTab) => {
      // Sprint ids are project-scoped, so clear the sprint filter on tab change.
      push({ ...state, tab, filters: { ...state.filters, sprint: undefined } });
    },
    [push, state],
  );

  const setView = React.useCallback(
    (view: WorkViewMode) => push({ ...state, view }),
    [push, state],
  );

  const setFilters = React.useCallback(
    (patch: Partial<WorkFilters>) => {
      push({ ...state, filters: { ...state.filters, ...patch } });
    },
    [push, state],
  );

  const clearFilter = React.useCallback(
    (key: keyof WorkFilters) => {
      setFilters({ [key]: undefined } as Partial<WorkFilters>);
    },
    [setFilters],
  );

  const clearAll = React.useCallback(() => {
    push({ tab: state.tab, view: state.view, filters: {} });
  }, [push, state.tab, state.view]);

  const activeFilterCount = FILTER_KEYS.reduce((count, key) => {
    const value = state.filters[key];
    return Array.isArray(value) ? count + (value.length ? 1 : 0) : count + (value ? 1 : 0);
  }, 0);

  return {
    tab: state.tab,
    view: state.view,
    filters: state.filters,
    activeFilterCount,
    setTab,
    setView,
    setFilters,
    clearFilter,
    clearAll,
  };
}
