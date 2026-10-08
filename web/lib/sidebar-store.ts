/**
 * Tiny external store for the sidebar collapse preference. Using a store (via
 * `useSyncExternalStore`) instead of a mount effect avoids hydration mismatch
 * and cascading renders, while still persisting to localStorage.
 */

const STORAGE_KEY = "issues:sidebar-collapsed";

let collapsed = false;
let initialized = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function read(): boolean {
  if (!initialized && typeof window !== "undefined") {
    try {
      collapsed = window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      collapsed = false;
    }
    initialized = true;
  }
  return collapsed;
}

export function subscribeSidebar(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSidebarCollapsed(): boolean {
  return read();
}

export function getSidebarCollapsedServer(): boolean {
  return false;
}

export function toggleSidebarCollapsed(): void {
  collapsed = !read();
  initialized = true;
  try {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
  } catch {
    // localStorage may be unavailable (private mode) — ignore.
  }
  emit();
}
