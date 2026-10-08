"use client";

import { useQuery } from "@tanstack/react-query";

import { getWikiPage, wikiKeys } from "../api";
import type { ID } from "@/types";

/** Full page detail (body, children, author, last editor). */
export function useWikiPage(pageId: ID | null) {
  return useQuery({
    queryKey: wikiKeys.page(pageId ?? "none"),
    queryFn: () => getWikiPage(pageId as ID),
    enabled: Boolean(pageId),
    staleTime: 15_000,
  });
}
