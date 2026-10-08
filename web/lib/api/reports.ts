import { api } from "./client";
import type { ID, WorkspaceOverview } from "@/types";

/** Aggregate reporting overview for a workspace (spec §12). */
export function getWorkspaceOverview(
  workspaceId: ID,
  signal?: AbortSignal,
): Promise<WorkspaceOverview> {
  return api.get<WorkspaceOverview>(`/workspaces/${workspaceId}/reports/overview`, {
    signal,
  });
}
