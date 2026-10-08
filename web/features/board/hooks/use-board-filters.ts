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
} from "../lib/filters";

export interface UseBoardFiltersResult {
  filters: IssueFilters;
  activeCount: number;
  hasFilters: boolean;
  setFilter: (patch: Partial<IssueFilters>) => void;
  clearFilters: () => void;
  /** Issue key currently open in the preview drawer (`?issue=ENG-123`). */
  issueKey: string | null;
  openIssue: (issueKey: string) => void;
  closeIssue: () => void;
}

/**
 * Board filter + issue-preview state lives in the URL so it is shareable and
 * survives navigation into the issue drawer (spec §37).
 */
export function useBoardFilters(): UseBoardFiltersResult {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = React.useMemo(
    () => filtersFromParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  const commit = React.useCallback(
    (nextFilters: IssueFilters, issueKey: string | null) => {
      const params = new URLSearchParams(filtersToParams(nextFilters));
      if (issueKey) params.set("issue", issueKey);
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router],
  );

  const issueKey = searchParams.get("issue");

  const setFilter = React.useCallback(
    (patch: Partial<IssueFilters>) => commit({ ...filters, ...patch }, issueKey),
    [commit, filters, issueKey],
  );

  const clearFilters = React.useCallback(
    () => commit(EMPTY_FILTERS, issueKey),
    [commit, issueKey],
  );

  const openIssue = React.useCallback(
    (key: string) => commit(filters, key),
    [commit, filters],
  );

  const closeIssue = React.useCallback(
    () => commit(filters, null),
    [commit, filters],
  );

  return {
    filters,
    activeCount: countActiveFilters(filters),
    hasFilters: hasActiveFilters(filters),
    setFilter,
    clearFilters,
    issueKey,
    openIssue,
    closeIssue,
  };
}
