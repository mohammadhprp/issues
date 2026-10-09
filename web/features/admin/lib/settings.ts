import type { AdminSettings, AdminSettingsPatch } from "../types";

/** Applies a partial settings change to a cached settings object (optimistic update). */
export function applySettingsPatch<T extends AdminSettings>(
  current: T | undefined,
  patch: AdminSettingsPatch,
): T | undefined {
  return current ? { ...current, ...patch } : undefined;
}
