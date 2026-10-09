import { api } from "@/lib/api/client";
import type { ID } from "@/types";

import type {
  AdminCursorPage,
  AdminSettings,
  AdminSettingsPatch,
  AdminStats,
  AdminUser,
  AdminUserPatch,
  AdminWorkspace,
  AdminWorkspaceDetail,
} from "./types";

export const ADMIN_PAGE_SIZE = 25;

export interface AdminListParams {
  q?: string;
  limit?: number;
  cursor?: string;
}

export function getAdminSettings(signal?: AbortSignal): Promise<AdminSettings> {
  return api.get<AdminSettings>("/admin/settings", { signal });
}

export function updateAdminSettings(patch: AdminSettingsPatch): Promise<AdminSettings> {
  return api.patch<AdminSettings>("/admin/settings", patch);
}

export function getAdminStats(signal?: AbortSignal): Promise<AdminStats> {
  return api.get<AdminStats>("/admin/stats", { signal });
}

export function listAdminUsers(
  params: AdminListParams,
  signal?: AbortSignal,
): Promise<AdminCursorPage<AdminUser>> {
  return api.get<AdminCursorPage<AdminUser>>("/admin/users", {
    query: { ...params },
    signal,
  });
}

export function updateAdminUser(id: ID, patch: AdminUserPatch): Promise<AdminUser> {
  return api.patch<AdminUser>(`/admin/users/${id}`, patch);
}

export function listAdminWorkspaces(
  params: AdminListParams,
  signal?: AbortSignal,
): Promise<AdminCursorPage<AdminWorkspace>> {
  return api.get<AdminCursorPage<AdminWorkspace>>("/admin/workspaces", {
    query: { ...params },
    signal,
  });
}

export function getAdminWorkspace(id: ID, signal?: AbortSignal): Promise<AdminWorkspaceDetail> {
  return api.get<AdminWorkspaceDetail>(`/admin/workspaces/${id}`, { signal });
}

export function deleteAdminWorkspace(id: ID): Promise<void> {
  return api.delete<void>(`/admin/workspaces/${id}`);
}

/** Removes a member by user id (not membership id). Refused with `last_owner`. */
export function removeAdminWorkspaceMember(workspaceId: ID, userId: ID): Promise<void> {
  return api.delete<void>(`/admin/workspaces/${workspaceId}/members/${userId}`);
}
