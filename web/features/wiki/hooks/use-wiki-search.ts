"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { searchWiki, wikiKeys, type WikiScope } from "../api";

/**
 * Full-text wiki search scoped to a workspace or project. Results already come
 * back most-relevant-first from PostgreSQL `ts_rank`, so we do not re-sort.
 */
export function useWikiSearch(scope: WikiScope, query: string, enabled = true) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: wikiKeys.search(scope, trimmed),
    queryFn: ({ signal }) => searchWiki(scope, trimmed, signal),
    enabled: enabled && trimmed.length > 0,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}
