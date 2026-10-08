import type { WorkspaceRole } from "@/types";

/** Workspace role rank mirroring the backend `rbac.workspaceRank` table. */
export const WORKSPACE_ROLE_RANK: Record<WorkspaceRole, number> = {
  owner: 3,
  admin: 2,
  member: 1,
};

export const WORKSPACE_ROLES: WorkspaceRole[] = ["owner", "admin", "member"];

export function workspaceRoleLabel(role: string | null | undefined): string {
  switch (role) {
    case "owner":
      return "Owner";
    case "admin":
      return "Admin";
    case "member":
      return "Member";
    default:
      return "Member";
  }
}

/** Owner or admin — can manage workspace configuration (spec §48). */
export function isWorkspaceAdmin(role: WorkspaceRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

/** Only the owner may transfer ownership or remove admins. */
export function isWorkspaceOwner(role: WorkspaceRole | null | undefined): boolean {
  return role === "owner";
}
