import type {
  IssueSummary,
  Label,
  Member,
  ProjectStatus,
  User,
} from "@/types";

import type { IssuePatch } from "./cache";

/** Build a displayable `User` from a workspace/project member for optimistic UI. */
export function memberToUser(member: Member): User {
  return {
    id: member.user_id,
    email: member.email,
    name: member.name,
    avatar_url: member.avatar_url,
    timezone: "UTC",
    is_super_admin: false,
    created_at: "",
  };
}

export function statusPatch(status: ProjectStatus): IssuePatch {
  return { status };
}

export function assigneePatch(
  userId: string | null,
  members: readonly Member[],
): IssuePatch {
  if (!userId) return { assignee: null };
  const member = members.find((item) => item.user_id === userId);
  return { assignee: member ? memberToUser(member) : null };
}

export function labelsPatch(
  labelIds: readonly string[],
  labels: readonly Label[],
): IssuePatch {
  return {
    labels: labels.filter((label) => labelIds.includes(label.id)),
  };
}

export function priorityPatch(priority: IssueSummary["priority"]): IssuePatch {
  return { priority };
}

export function sprintPatch(sprintId: string | null): IssuePatch {
  return { sprint_id: sprintId };
}
