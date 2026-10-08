"use client";

import { useQuery } from "@tanstack/react-query";

import type { ID } from "@/types";

import { listWorkspaceTeams, wikiKeys } from "../api";

/** Workspace teams, fetched once per workspace for the sharing picker. */
export function useWikiTeams(workspaceId: ID, enabled = true) {
  return useQuery({
    queryKey: wikiKeys.teams(workspaceId),
    queryFn: ({ signal }) => listWorkspaceTeams(workspaceId, signal),
    enabled: Boolean(workspaceId) && enabled,
    staleTime: 60_000,
  });
}
