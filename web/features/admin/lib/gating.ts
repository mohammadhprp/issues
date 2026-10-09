import type { User } from "@/types";

/** Instance flags from `GET /auth/config` (or the admin settings, same shape). */
export interface InstanceFlags {
  registration_enabled?: boolean;
  workspace_creation_enabled?: boolean;
}

export const REGISTRATION_DISABLED_MESSAGE =
  "Registration is currently disabled. Contact an administrator.";

export const WORKSPACE_CREATION_DISABLED_REASON =
  "Workspace creation is disabled on this instance. Ask an administrator to invite you to a workspace.";

export const SELF_ADMIN_REASON = "You can't change your own admin access";

/** Only super admins may open the `/admin` area. */
export function canAccessAdmin(user: Pick<User, "is_super_admin"> | null | undefined): boolean {
  return user?.is_super_admin === true;
}

/**
 * Super admins can always create workspaces. Everyone else needs the flag.
 * Unknown flags fail open so the UI never hides the action on a config error;
 * the API still enforces `workspace_creation_disabled`.
 */
export function canCreateWorkspace(
  user: Pick<User, "is_super_admin"> | null | undefined,
  flags: InstanceFlags | null | undefined,
): boolean {
  if (user?.is_super_admin) return true;
  return flags?.workspace_creation_enabled !== false;
}

/** Registration is open unless the flag is explicitly off (fails open, API enforces). */
export function isRegistrationOpen(flags: InstanceFlags | null | undefined): boolean {
  return flags?.registration_enabled !== false;
}

/** Returns the reason an admin cannot change a user's access, or null when allowed. */
export function userAdminBlockReason(
  actor: Pick<User, "id"> | null | undefined,
  target: { id: string },
): string | null {
  return actor?.id === target.id ? SELF_ADMIN_REASON : null;
}

/** Destructive confirmation: the typed value must exactly match the workspace slug. */
export function isSlugConfirmed(typed: string, slug: string): boolean {
  return slug.length > 0 && typed.trim() === slug;
}
