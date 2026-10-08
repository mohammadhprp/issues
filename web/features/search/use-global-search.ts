"use client";

import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { listProjects } from "@/lib/api/projects";
import {
  EMPTY_GLOBAL_SEARCH,
  globalSearchKeys,
  searchGlobal,
  type GlobalSearchResults,
} from "@/lib/api/search";

/** Global search only fires once the trimmed query reaches this length. */
export const MIN_SEARCH_LENGTH = 2;
const DEBOUNCE_MS = 200;

/**
 * Trailing-edge debounce. Returns `value` unchanged after `delay`ms of quiet,
 * so keystrokes do not each trigger a network request.
 */
export function useDebouncedValue<T>(value: T, delay = DEBOUNCE_MS): T {
  const [debounced, setDebounced] = React.useState(value);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

export interface GlobalSearchState {
  /** The debounced query actually used for the request. */
  query: string;
  /** Whether the query is long enough to search. */
  enabled: boolean;
  /** True while a request is in flight (or the debounce has not settled). */
  isSearching: boolean;
  results: GlobalSearchResults;
}

/**
 * Debounced, abortable global search. The `signal` handed to `queryFn` is
 * forwarded to `fetch`, so TanStack Query cancels superseded requests when the
 * query changes or the component unmounts.
 */
export function useGlobalSearch(query: string): GlobalSearchState {
  const trimmed = query.trim();
  const debounced = useDebouncedValue(trimmed);
  const enabled = debounced.length >= MIN_SEARCH_LENGTH;

  const result = useQuery({
    queryKey: globalSearchKeys.query(debounced),
    queryFn: ({ signal }) => searchGlobal(debounced, signal),
    enabled,
    staleTime: 30_000,
    retry: false,
    placeholderData: keepPreviousData,
  });

  const isSearching = enabled && (result.isFetching || trimmed !== debounced);

  return {
    query: debounced,
    enabled,
    isSearching,
    results: result.data ?? EMPTY_GLOBAL_SEARCH,
  };
}

export interface ProjectIndexEntry {
  key: string;
  workspaceSlug: string;
}

/**
 * `project_id → { key, workspaceSlug }` lookup. Issue search hits carry only a
 * `project_id`, so this index is what lets the palette build a correct
 * `/w/{slug}/projects/{key}/issues/{key}` link across workspaces.
 */
export function useProjectIndex(enabled: boolean): Map<string, ProjectIndexEntry> {
  const { workspaces } = useSession();

  const queries = React.useMemo(
    () =>
      workspaces.map((workspace) => ({
        queryKey: globalSearchKeys.projectIndex(workspace.id),
        queryFn: () => listProjects(workspace.id),
        staleTime: 5 * 60_000,
        enabled: enabled && workspaces.length > 0,
      })),
    [workspaces, enabled],
  );

  const results = useQueries({ queries });

  return React.useMemo(() => {
    const index = new Map<string, ProjectIndexEntry>();
    results.forEach((result, i) => {
      const slug = workspaces[i]?.slug;
      if (!slug) return;
      for (const project of result.data ?? []) {
        index.set(project.id, { key: project.key, workspaceSlug: slug });
      }
    });
    return index;
  }, [results, workspaces]);
}
