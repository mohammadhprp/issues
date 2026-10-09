import { ApiError } from "@/lib/api/client";

import { REGISTRATION_DISABLED_MESSAGE, SELF_ADMIN_REASON } from "./gating";

/**
 * Turns an API error into the copy the admin console shows inline (per row or
 * per dialog), so the same refusal never reads as a generic failure. Unknown
 * codes fall back to the server's own message.
 */
export function adminErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  switch (error.code) {
    case "cannot_modify_self":
      return SELF_ADMIN_REASON;
    case "last_super_admin":
      return "This instance needs at least one super admin. Grant someone else admin first.";
    case "last_owner":
      return "The workspace must keep at least one owner.";
    case "registration_disabled":
      return REGISTRATION_DISABLED_MESSAGE;
    default:
      return error.message || fallback;
  }
}
