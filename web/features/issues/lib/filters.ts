"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import type { IssueType, Priority } from "@/types";

import { DEFAULT_SORT, type IssueFilterState, type IssueViewMode } from "../types";

const PRIORITIES: Priority[] = ["urgent", "high", "medium", "low"];
const TYPES: IssueType[] = ["epic", "story", "task", "bug", "subtask"];

export interface IssueUrlState {
  filters: IssueFilterState;
  view: IssueViewMode;
  sort: string;
}

function csv(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function parseIssueSearchParams(params: URLSearchParams): IssueUrlState {
  const priority = csv(params.get("priority")).filter((value): value is Priority =>
    PRIORITIES.includes(value as Priority),
  );
  const type = csv(params.get("type")).filter((value): value is IssueType =>
    TYPES.includes(value as IssueType),
  );
  const due = params.get("due");
  const view = params.get("view") === "board" ? "board" : "list";

  const filters: IssueFilterState = {
    status: params.get("status") ?? undefined,
    priority: priority.length ? priority : undefined,
    assignee: params.get("assignee") ?? undefined,
    reporter: params.get("reporter") ?? undefined,
    type: type.length ? type : undefined,
    sprint: params.get("sprint") ?? undefined,
    epic: params.get("epic") ?? undefined,
    label: params.get("label") ?? undefined,
    due: due === "overdue" || due === "this_week" ? due : undefined,
    due_from: params.get("due_from") ?? undefined,
    due_to: params.get("due_to") ?? undefined,
    created_from: params.get("created_from") ?? undefined,
    created_to: params.get("created_to") ?? undefined,
    updated_from: params.get("updated_from") ?? undefined,
    updated_to: params.get("updated_to") ?? undefined,
    q: params.get("q") ?? undefined,
    sort: params.get("sort") ?? undefined,
  };

  return { filters, view, sort: filters.sort ?? DEFAULT_SORT };
}

export function buildIssueSearchParams(state: IssueUrlState): URLSearchParams {
  const params = new URLSearchParams();
  const { filters, view, sort } = state;
  const put = (key: string, value: string | undefined) => {
    if (value) params.set(key, value);
  };
  put("status", filters.status);
  put("priority", filters.priority?.join(","));
  put("assignee", filters.assignee);
  put("reporter", filters.reporter);
  put("type", filters.type?.join(","));
  put("sprint", filters.sprint);
  put("epic", filters.epic);
  put("label", filters.label);
  put("due", filters.due);
  put("due_from", filters.due_from);
  put("due_to", filters.due_to);
  put("created_from", filters.created_from);
  put("created_to", filters.created_to);
  put("updated_from", filters.updated_from);
  put("updated_to", filters.updated_to);
  put("q", filters.q);
  if (sort && sort !== DEFAULT_SORT) put("sort", sort);
  if (view === "board") put("view", view);
  return params;
}

const FILTER_KEYS: Array<keyof IssueFilterState> = [
  "status",
  "priority",
  "assignee",
  "reporter",
  "type",
  "sprint",
  "epic",
  "label",
  "due",
  "due_from",
  "due_to",
  "created_from",
  "created_to",
  "updated_from",
  "updated_to",
];

export function countActiveFilters(filters: IssueFilterState): number {
  let count = 0;
  for (const key of FILTER_KEYS) {
    const value = filters[key];
    if (Array.isArray(value) ? value.length > 0 : Boolean(value)) count += 1;
  }
  return count;
}

/** Filter/sort/view state lives in the URL so lists are shareable (spec §37). */
export function useIssueFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const state = React.useMemo(
    () => parseIssueSearchParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  const push = React.useCallback(
    (next: IssueUrlState, mode: "push" | "replace" = "replace") => {
      const query = buildIssueSearchParams(next).toString();
      const url = query ? `${pathname}?${query}` : pathname;
      if (mode === "push") router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [pathname, router],
  );

  const setFilters = React.useCallback(
    (patch: Partial<IssueFilterState>) => {
      push({ ...state, filters: { ...state.filters, ...patch } });
    },
    [push, state],
  );

  const clearFilter = React.useCallback(
    (key: keyof IssueFilterState) => {
      setFilters({ [key]: undefined } as Partial<IssueFilterState>);
    },
    [setFilters],
  );

  const clearAll = React.useCallback(() => {
    push({ filters: {}, view: state.view, sort: DEFAULT_SORT });
  }, [push, state.view]);

  const setView = React.useCallback(
    (view: IssueViewMode) => {
      push({ ...state, view });
    },
    [push, state],
  );

  const setSort = React.useCallback(
    (sort: string) => {
      push({ ...state, sort, filters: { ...state.filters, sort } });
    },
    [push, state],
  );

  return {
    filters: state.filters,
    view: state.view,
    sort: state.sort,
    activeFilterCount: countActiveFilters(state.filters),
    setFilters,
    clearFilter,
    clearAll,
    setView,
    setSort,
    replace: push,
  };
}
