"use client";

import { useQuery } from "@tanstack/react-query";

import { useSession } from "@/components/providers/session-provider";
import { canCreateWorkspace } from "@/features/admin/lib/gating";
import { getAuthConfig } from "@/lib/api/auth";
import { queryKeys } from "@/lib/query/keys";

/** Public instance flags (registration, workspace creation). Cached for a minute. */
export function useAuthConfig() {
  return useQuery({
    queryKey: queryKeys.authConfig,
    queryFn: ({ signal }) => getAuthConfig(signal),
    staleTime: 60_000,
    retry: false,
  });
}

/** Whether the signed-in user may create a workspace right now (super admins always may). */
export function useCanCreateWorkspace(): boolean {
  const { user } = useSession();
  const { data } = useAuthConfig();
  return canCreateWorkspace(user, data);
}
