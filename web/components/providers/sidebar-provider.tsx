"use client";

import * as React from "react";

import {
  getSidebarCollapsed,
  getSidebarCollapsedServer,
  subscribeSidebar,
  toggleSidebarCollapsed,
} from "@/lib/stores/sidebar-store";

/** Collapsible sections of the workspace sidebar. */
export type SidebarGroupId = "workspace" | "teams" | "projects";

const GROUP_IDS: readonly SidebarGroupId[] = ["workspace", "teams", "projects"];
const VALID_GROUP_IDS = new Set<string>(GROUP_IDS);

const PREFS_STORAGE_KEY = "issues:sidebar-prefs:v1";

interface SidebarPrefs {
  /** Group ids explicitly collapsed by the user; everything else is open. */
  collapsedGroups: SidebarGroupId[];
  /** Whether the "What's new" footer card has been dismissed. */
  whatsNewDismissed: boolean;
}

const DEFAULT_PREFS: SidebarPrefs = {
  collapsedGroups: [],
  whatsNewDismissed: false,
};

/**
 * Tiny external store for sidebar preferences (group collapse + What's-new
 * dismissal), mirroring `lib/stores/sidebar-store.ts`: read localStorage once and keep
 * a stable snapshot so SSR/first paint agree and re-renders stay cheap.
 */
let prefsCache: SidebarPrefs = DEFAULT_PREFS;
let prefsInitialized = false;
const prefListeners = new Set<() => void>();

function emitPrefs(): void {
  for (const listener of prefListeners) listener();
}

function readPrefs(): SidebarPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<SidebarPrefs> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_PREFS;
    const collapsedGroups = Array.isArray(parsed.collapsedGroups)
      ? parsed.collapsedGroups.filter(
          (value): value is SidebarGroupId =>
            typeof value === "string" && VALID_GROUP_IDS.has(value),
        )
      : [];
    return {
      collapsedGroups,
      whatsNewDismissed: parsed.whatsNewDismissed === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function getPrefsSnapshot(): SidebarPrefs {
  if (!prefsInitialized && typeof window !== "undefined") {
    prefsCache = readPrefs();
    prefsInitialized = true;
  }
  return prefsCache;
}

function getPrefsServerSnapshot(): SidebarPrefs {
  return DEFAULT_PREFS;
}

function subscribePrefs(listener: () => void): () => void {
  prefListeners.add(listener);
  return () => {
    prefListeners.delete(listener);
  };
}

function setPrefs(next: SidebarPrefs): void {
  prefsCache = next;
  prefsInitialized = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // localStorage may be unavailable (private mode) — ignore.
    }
  }
  emitPrefs();
}

interface SidebarContextValue {
  collapsed: boolean;
  toggleCollapsed: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  /** Whether a collapsible group is currently expanded. */
  isGroupOpen: (id: SidebarGroupId) => boolean;
  toggleGroup: (id: SidebarGroupId) => void;
  whatsNewDismissed: boolean;
  dismissWhatsNew: () => void;
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const collapsed = React.useSyncExternalStore(
    subscribeSidebar,
    getSidebarCollapsed,
    getSidebarCollapsedServer,
  );
  const prefs = React.useSyncExternalStore(
    subscribePrefs,
    getPrefsSnapshot,
    getPrefsServerSnapshot,
  );
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const isGroupOpen = React.useCallback(
    (id: SidebarGroupId) => !prefs.collapsedGroups.includes(id),
    [prefs.collapsedGroups],
  );

  const toggleGroup = React.useCallback((id: SidebarGroupId) => {
    const current = getPrefsSnapshot().collapsedGroups;
    const next = current.includes(id)
      ? current.filter((value) => value !== id)
      : [...current, id];
    setPrefs({ ...getPrefsSnapshot(), collapsedGroups: next });
  }, []);

  const dismissWhatsNew = React.useCallback(() => {
    setPrefs({ ...getPrefsSnapshot(), whatsNewDismissed: true });
  }, []);

  const value = React.useMemo<SidebarContextValue>(
    () => ({
      collapsed,
      toggleCollapsed: toggleSidebarCollapsed,
      mobileOpen,
      setMobileOpen,
      isGroupOpen,
      toggleGroup,
      whatsNewDismissed: prefs.whatsNewDismissed,
      dismissWhatsNew,
    }),
    [collapsed, mobileOpen, isGroupOpen, toggleGroup, prefs.whatsNewDismissed, dismissWhatsNew],
  );

  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar(): SidebarContextValue {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within <SidebarProvider>");
  }
  return context;
}
