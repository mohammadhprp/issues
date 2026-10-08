import type { Project, ProjectStatus, StatusCategory } from "@/types";

/** Project keys are 2–10 uppercase letters/digits (backend `projectKeyRe`). */
export const PROJECT_KEY_PATTERN = /^[A-Z0-9]{2,10}$/;

export function normalizeProjectKey(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidProjectKey(raw: string): boolean {
  return PROJECT_KEY_PATTERN.test(normalizeProjectKey(raw));
}

/** Derive a key suggestion from a project name (uppercase, alnum, ≤10). */
export function suggestProjectKey(name: string): string {
  const derived = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 10);
  return derived.length >= 2 ? derived : "";
}

export const STATUS_CATEGORIES: StatusCategory[] = [
  "backlog",
  "todo",
  "in_progress",
  "review",
  "done",
  "canceled",
];

export function statusCategoryLabel(category: string): string {
  return category
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Suggested semantic color token names accepted by the status API. */
export const STATUS_COLOR_TOKENS = [
  "gray",
  "blue",
  "amber",
  "violet",
  "green",
  "orange",
  "red",
] as const;

export const LABEL_COLOR_TOKENS = STATUS_COLOR_TOKENS;

import { labelColor } from "@/components/issues/labels";

/**
 * Resolve a token name or raw color to a CSS color value. Delegates to the
 * canonical label-color map so named palette colors ("blue", "violet", …)
 * resolve to real semantic tokens instead of undefined `var(--blue)`.
 */
export function colorTokenValue(color: string): string {
  return labelColor(color);
}

export function sortStatuses(statuses: ProjectStatus[]): ProjectStatus[] {
  return [...statuses].sort((a, b) => a.position - b.position);
}

/**
 * Filter by name/key and order projects by favorites, then recency, then name.
 * Kept as a pure function so the list component needs no memoization.
 */
export function sortProjects(
  projects: Project[],
  query: string,
  favorites: string[],
  recent: string[],
): Project[] {
  const needle = query.trim().toLowerCase();
  const list = needle
    ? projects.filter(
        (project) =>
          project.name.toLowerCase().includes(needle) ||
          project.key.toLowerCase().includes(needle),
      )
    : projects;

  const favoriteSet = new Set(favorites);
  const recentOrder = new Map(recent.map((id, index) => [id, index]));
  return [...list].sort((a, b) => {
    const favA = favoriteSet.has(a.id) ? 0 : 1;
    const favB = favoriteSet.has(b.id) ? 0 : 1;
    if (favA !== favB) return favA - favB;
    const ra = recentOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER;
    const rb = recentOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name);
  });
}

const FAVORITES_PREFIX = "issues:project-favorites:";
const RECENT_PREFIX = "issues:project-recent:";
const RECENT_LIMIT = 6;

function readList(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeList(key: string, value: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be unavailable (private mode) — favorites are non-critical */
  }
}

export function getFavoriteProjects(workspaceId: string): string[] {
  return readList(`${FAVORITES_PREFIX}${workspaceId}`);
}

export function toggleFavoriteProject(workspaceId: string, projectId: string): string[] {
  const current = getFavoriteProjects(workspaceId);
  const next = current.includes(projectId)
    ? current.filter((id) => id !== projectId)
    : [projectId, ...current];
  writeList(`${FAVORITES_PREFIX}${workspaceId}`, next);
  return next;
}

export function getRecentProjects(workspaceId: string): string[] {
  return readList(`${RECENT_PREFIX}${workspaceId}`);
}

export function recordRecentProject(workspaceId: string, projectId: string): void {
  const current = getRecentProjects(workspaceId).filter((id) => id !== projectId);
  writeList(`${RECENT_PREFIX}${workspaceId}`, [projectId, ...current].slice(0, RECENT_LIMIT));
}
