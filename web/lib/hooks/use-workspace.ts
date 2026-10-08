"use client";

import { useQuery } from "@tanstack/react-query";
import * as React from "react";

import { listMembers } from "@/lib/api/workspaces";
import { queryKeys } from "@/lib/query/keys";
import type { ID, Member, Workspace } from "@/types";
import { useSession } from "@/components/providers/session-provider";

/** Resolve a workspace from the session by slug. */
export function useWorkspaceBySlug(slug: string | undefined): {
  workspace: Workspace | null;
  isLoading: boolean;
} {
  const { workspaces, isLoading } = useSession();
  const workspace = React.useMemo(
    () => (slug ? workspaces.find((item) => item.slug === slug) ?? null : null),
    [workspaces, slug],
  );
  return { workspace, isLoading };
}

/** Workspace members for pickers and the sidebar (kept fresh, cached). */
export function useWorkspaceMembers(workspaceId: ID | null | undefined) {
  return useQuery({
    queryKey: queryKeys.workspaces.members(workspaceId ?? "none"),
    queryFn: () => listMembers(workspaceId as ID),
    enabled: Boolean(workspaceId),
    staleTime: 5 * 60_000,
  });
}

/** Member lookup map for rendering assignees by id. */
export function useMemberIndex(members: Member[] | undefined): Map<string, Member> {
  return React.useMemo(() => {
    const map = new Map<string, Member>();
    for (const member of members ?? []) map.set(member.user_id, member);
    return map;
  }, [members]);
}
