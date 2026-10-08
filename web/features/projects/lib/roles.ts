"use client";

import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import type { Project } from "@/types";

import { useProjectMembers } from "../hooks";

/** Project role ranks mirror the backend `rbac.projectRank` table (spec §15). */
export const PROJECT_ROLE_RANK = {
  admin: 4,
  manager: 3,
  product_owner: 3,
  member: 1,
} as const;

export type ProjectRole = keyof typeof PROJECT_ROLE_RANK;

export const PROJECT_ROLES: ProjectRole[] = [
  "admin",
  "manager",
  "product_owner",
  "member",
];

export function projectRoleLabel(role: string | null | undefined): string {
  switch (role) {
    case "admin":
      return "Project Admin";
    case "manager":
      return "Project Manager";
    case "product_owner":
      return "Product Owner";
    case "member":
      return "Member";
    default:
      return "Member";
  }
}

export interface ProjectPermissions {
  role: ProjectRole;
  /** Project Admin — configuration, workflow, members, integrations. */
  canManageProject: boolean;
  /** Project Manager / PO / Admin — sprints, board, backlog, reports. */
  canPlanSprints: boolean;
  /** Project Manager / PO / Admin — backlog ordering and epics. */
  canManageBacklog: boolean;
  /** Any member — create/edit issues, comment. */
  canContribute: boolean;
  /** True while the effective role is still being resolved. */
  isLoading: boolean;
}

/**
 * Resolve the signed-in user's effective project role. The backend derives the
 * same result: workspace owner/admin and the project lead implicitly hold
 * Project Admin; otherwise the explicit `project_members.role` applies, with
 * workspace membership granting the base Member role.
 */
export function useProjectPermissions(project: Project): ProjectPermissions {
  const { workspace } = useWorkspace();
  const { user } = useSession();
  const membersQuery = useProjectMembers(project.id);

  const workspaceAdmin =
    workspace.role === "owner" || workspace.role === "admin";
  const isLead = Boolean(user && project.lead_id === user.id);

  const role = React.useMemo<ProjectRole>(() => {
    if (workspaceAdmin || isLead) return "admin";
    const member = membersQuery.data?.find((item) => item.user_id === user?.id);
    const explicit = member?.role as ProjectRole | undefined;
    if (explicit && explicit in PROJECT_ROLE_RANK) return explicit;
    return "member";
  }, [workspaceAdmin, isLead, membersQuery.data, user?.id]);

  const rank = PROJECT_ROLE_RANK[role];

  return {
    role,
    canManageProject: rank >= PROJECT_ROLE_RANK.admin,
    canPlanSprints: rank >= PROJECT_ROLE_RANK.manager,
    canManageBacklog: rank >= PROJECT_ROLE_RANK.manager,
    canContribute: rank >= PROJECT_ROLE_RANK.member,
    isLoading: membersQuery.isPending && !workspaceAdmin && !isLead,
  };
}
