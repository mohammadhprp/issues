import { describe, expect, it } from "vitest";

import {
  REGISTRATION_DISABLED_MESSAGE,
  SELF_ADMIN_REASON,
  canAccessAdmin,
  canCreateWorkspace,
  isRegistrationOpen,
  isSlugConfirmed,
  userAdminBlockReason,
} from "@/features/admin/lib/gating";
import { applySettingsPatch } from "@/features/admin/lib/settings";
import type { AdminSettings } from "@/features/admin/types";

describe("canAccessAdmin", () => {
  it("is true only for super admins", () => {
    expect(canAccessAdmin({ is_super_admin: true })).toBe(true);
    expect(canAccessAdmin({ is_super_admin: false })).toBe(false);
  });

  it("is false when the user is unknown", () => {
    expect(canAccessAdmin(null)).toBe(false);
    expect(canAccessAdmin(undefined)).toBe(false);
  });
});

describe("canCreateWorkspace", () => {
  it("always allows super admins, even when the flag is off", () => {
    expect(
      canCreateWorkspace({ is_super_admin: true }, { workspace_creation_enabled: false }),
    ).toBe(true);
  });

  it("blocks normal users only when the flag is explicitly off", () => {
    expect(
      canCreateWorkspace({ is_super_admin: false }, { workspace_creation_enabled: false }),
    ).toBe(false);
    expect(
      canCreateWorkspace({ is_super_admin: false }, { workspace_creation_enabled: true }),
    ).toBe(true);
  });

  it("fails open while the flags are still loading", () => {
    expect(canCreateWorkspace({ is_super_admin: false }, undefined)).toBe(true);
    expect(canCreateWorkspace({ is_super_admin: false }, null)).toBe(true);
  });
});

describe("isRegistrationOpen", () => {
  it("is open unless the flag is explicitly off", () => {
    expect(isRegistrationOpen(undefined)).toBe(true);
    expect(isRegistrationOpen({ registration_enabled: true })).toBe(true);
    expect(isRegistrationOpen({ registration_enabled: false })).toBe(false);
  });
});

describe("userAdminBlockReason", () => {
  it("blocks changing your own access", () => {
    expect(userAdminBlockReason({ id: "u1" }, { id: "u1" })).toBe(SELF_ADMIN_REASON);
  });

  it("allows changing other users", () => {
    expect(userAdminBlockReason({ id: "u1" }, { id: "u2" })).toBeNull();
  });

  it("does not block when the actor is unknown", () => {
    expect(userAdminBlockReason(null, { id: "u2" })).toBeNull();
  });
});

describe("isSlugConfirmed", () => {
  it("requires an exact slug match after trimming", () => {
    expect(isSlugConfirmed("acme", "acme")).toBe(true);
    expect(isSlugConfirmed("  acme  ", "acme")).toBe(true);
    expect(isSlugConfirmed("acme", "acme-inc")).toBe(false);
  });

  it("never confirms against an empty slug", () => {
    expect(isSlugConfirmed("", "")).toBe(false);
  });
});

describe("applySettingsPatch", () => {
  const current: AdminSettings = {
    registration_enabled: true,
    workspace_creation_enabled: true,
  };

  it("merges a partial patch", () => {
    expect(applySettingsPatch(current, { registration_enabled: false })).toEqual({
      registration_enabled: false,
      workspace_creation_enabled: true,
    });
  });

  it("returns undefined when there is nothing cached", () => {
    expect(applySettingsPatch(undefined, { registration_enabled: false })).toBeUndefined();
  });

  it("keeps the disabled-registration copy stable", () => {
    expect(REGISTRATION_DISABLED_MESSAGE).toMatch(/disabled/i);
  });
});
