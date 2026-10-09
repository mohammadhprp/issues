"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import * as React from "react";

import { listProjectSprints } from "@/features/projects/api";
import { useMounted } from "@/lib/hooks/use-mounted";
import { queryKeys } from "@/lib/query/keys";
import type { ID, Project, Sprint } from "@/types";

import { getWorkspaceReport, type WorkspaceReport } from "../api";

export const homeKeys = {
  report: (workspaceId: ID) => ["workspaces", workspaceId, "report", "home"] as const,
};

/** Headline workspace metrics (open/overdue/completed/points). */
export function useWorkspaceReport(workspaceId: ID) {
  return useQuery<WorkspaceReport>({
    queryKey: homeKeys.report(workspaceId),
    queryFn: ({ signal }) => getWorkspaceReport(workspaceId, signal),
    staleTime: 60_000,
  });
}

export interface ActiveSprintEntry {
  sprint: Sprint;
  project: Project;
}

/** Active sprints across the workspace, annotated with their project. */
export function useActiveSprints(projects: Project[]): {
  data: ActiveSprintEntry[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
} {
  const queries = useQueries({
    queries: projects.map((project) => ({
      queryKey: queryKeys.projects.sprints(project.id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        listProjectSprints(project.id, signal),
      staleTime: 60_000,
    })),
  });

  const data: ActiveSprintEntry[] = [];
  projects.forEach((project, index) => {
    const sprints = queries[index]?.data ?? [];
    for (const sprint of sprints) {
      if (sprint.status === "active") data.push({ sprint, project });
    }
  });

  return {
    data,
    isLoading: projects.length > 0 && queries.some((query) => query.isPending),
    isError: projects.length > 0 && queries.every((query) => query.isError),
    refetch: () => {
      for (const query of queries) void query.refetch();
    },
  };
}

export type HomeSectionId =
  | "stats"
  | "my-open-issues"
  | "due-soon"
  | "recent-activity"
  | "active-sprint"
  | "recent-projects"
  | "notifications";

export interface HomeSection {
  id: HomeSectionId;
  label: string;
}

/** Every customizable section, in the fixed order they render on Home. */
export const HOME_SECTIONS: readonly HomeSection[] = [
  { id: "stats", label: "Workspace pulse" },
  { id: "my-open-issues", label: "My open issues" },
  { id: "due-soon", label: "Due soon" },
  { id: "recent-activity", label: "Recent activity" },
  { id: "active-sprint", label: "Active sprints" },
  { id: "recent-projects", label: "Recent projects" },
  { id: "notifications", label: "Notifications" },
];

const HOME_SECTIONS_KEY = "issues:home-sections:v1";
const ALL_SECTION_IDS = HOME_SECTIONS.map((section) => section.id);
const VALID_SECTION_IDS = new Set<string>(ALL_SECTION_IDS);

/**
 * Tiny external store (mirrors `lib/stores/sidebar-store.ts`): reads localStorage once
 * and caches the result so `getSnapshot` stays referentially stable, which keeps
 * SSR/hydration identical and avoids cascading renders.
 */
let enabledCache: HomeSectionId[] = ALL_SECTION_IDS;
let initialized = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Read the enabled section ids, defaulting to "everything" when unset/invalid. */
function readEnabledSections(): HomeSectionId[] {
  if (typeof window === "undefined") return ALL_SECTION_IDS;
  try {
    const raw = window.localStorage.getItem(HOME_SECTIONS_KEY);
    if (!raw) return ALL_SECTION_IDS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return ALL_SECTION_IDS;
    return parsed.filter(
      (value): value is HomeSectionId =>
        typeof value === "string" && VALID_SECTION_IDS.has(value),
    );
  } catch {
    return ALL_SECTION_IDS;
  }
}

function getSnapshot(): HomeSectionId[] {
  if (!initialized && typeof window !== "undefined") {
    enabledCache = readEnabledSections();
    initialized = true;
  }
  return enabledCache;
}

function getServerSnapshot(): HomeSectionId[] {
  return ALL_SECTION_IDS;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Apply a new enabled set, persist it, and notify subscribers immediately. */
function setEnabled(next: HomeSectionId[]): void {
  enabledCache = next;
  initialized = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HOME_SECTIONS_KEY, JSON.stringify(next));
    } catch {
      // Storage may be unavailable (private mode) — customization is non-critical.
    }
  }
  emit();
}

export interface HomeSectionsState {
  sections: readonly HomeSection[];
  isVisible: (id: HomeSectionId) => boolean;
  toggle: (id: HomeSectionId) => void;
  showAll: () => void;
  hideAll: () => void;
  reset: () => void;
  /** False during SSR/first paint, true once the stored prefs have been read. */
  mounted: boolean;
}

/**
 * Per-user Home section visibility, persisted to localStorage. The store reads
 * only on the client, so the server and first client render agree (no hydration
 * mismatch); until then every section is considered enabled.
 */
export function useHomeSections(): HomeSectionsState {
  const mounted = useMounted();
  const enabled = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const isVisible = React.useCallback(
    (id: HomeSectionId) => enabled.includes(id),
    [enabled],
  );

  const toggle = React.useCallback((id: HomeSectionId) => {
    const current = getSnapshot();
    const next = current.includes(id)
      ? current.filter((value) => value !== id)
      : [...current, id];
    setEnabled(next);
  }, []);

  const showAll = React.useCallback(() => setEnabled(ALL_SECTION_IDS), []);
  const hideAll = React.useCallback(() => setEnabled([]), []);
  const reset = React.useCallback(() => setEnabled(ALL_SECTION_IDS), []);

  return {
    sections: HOME_SECTIONS,
    isVisible,
    toggle,
    showAll,
    hideAll,
    reset,
    mounted,
  };
}
