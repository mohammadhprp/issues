"use client";

import * as React from "react";

import { useMounted } from "@/lib/hooks/use-mounted";
import {
  DEFAULT_DESIGN,
  DESIGNS,
  DESIGN_STORAGE_KEY,
  isDesignId,
  type DesignId,
} from "@/lib/themes";

export { DESIGNS };
export type { DesignId };

/**
 * Tiny external store for the design-system preference, mirroring
 * `lib/stores/sidebar-store.ts`. Using a store (via `useSyncExternalStore`) instead of
 * a mount effect avoids hydration mismatch and cascading renders, while still
 * persisting to localStorage. `data-theme` is written by `DesignThemeSync`.
 */

let design: DesignId = DEFAULT_DESIGN;
let initialized = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function read(): DesignId {
  if (!initialized && typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(DESIGN_STORAGE_KEY);
      design = isDesignId(stored) ? stored : DEFAULT_DESIGN;
    } catch {
      design = DEFAULT_DESIGN;
    }
    initialized = true;
  }
  return design;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDesign(): DesignId {
  return read();
}

export function getDesignServer(): DesignId {
  return DEFAULT_DESIGN;
}

export function setDesign(next: DesignId): void {
  design = isDesignId(next) ? next : DEFAULT_DESIGN;
  initialized = true;
  try {
    window.localStorage.setItem(DESIGN_STORAGE_KEY, design);
  } catch {
    // localStorage may be unavailable (private mode) — ignore.
  }
  emit();
}

export interface UseDesignResult {
  design: DesignId;
  setDesign: (next: DesignId) => void;
  mounted: boolean;
}

export function useDesign(): UseDesignResult {
  const design = React.useSyncExternalStore(
    subscribe,
    getDesign,
    getDesignServer,
  );
  const mounted = useMounted();
  return { design, setDesign, mounted };
}
