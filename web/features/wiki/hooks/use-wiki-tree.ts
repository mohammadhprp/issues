"use client";

import { useQuery } from "@tanstack/react-query";

import { listWikiTree, wikiKeys, type WikiScope } from "../api";

/** Ordered, nested page tree for the current wiki scope. */
export function useWikiTree(scope: WikiScope) {
  return useQuery({
    queryKey: wikiKeys.tree(scope),
    queryFn: () => listWikiTree(scope),
    staleTime: 30_000,
  });
}
