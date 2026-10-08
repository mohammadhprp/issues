import type { IssueSummary } from "@/types";

/**
 * URL-driven issue filters shared by the Board and Backlog screens. All values
 * are plain strings so they round-trip cleanly through the query string; an
 * empty string means "no filter for this field".
 */
export interface IssueFilters {
  q: string;
  assignee: string;
  priority: string;
  type: string;
  label: string;
  sprint: string;
}

export const EMPTY_FILTERS: IssueFilters = {
  q: "",
  assignee: "",
  priority: "",
  type: "",
  label: "",
  sprint: "",
};

export const FILTER_PARAM_KEYS = [
  "q",
  "assignee",
  "priority",
  "type",
  "label",
  "sprint",
] as const satisfies ReadonlyArray<keyof IssueFilters>;

/** Read the filter set from URL search params. Unknown params are ignored. */
export function filtersFromParams(params: URLSearchParams): IssueFilters {
  const filters = { ...EMPTY_FILTERS };
  for (const key of FILTER_PARAM_KEYS) {
    filters[key] = params.get(key)?.trim() ?? "";
  }
  return filters;
}

/** Serialize a filter set to a plain object suitable for `URLSearchParams`. */
export function filtersToParams(filters: IssueFilters): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of FILTER_PARAM_KEYS) {
    const value = filters[key].trim();
    if (value) out[key] = value;
  }
  return out;
}

export function hasActiveFilters(filters: IssueFilters): boolean {
  return FILTER_PARAM_KEYS.some((key) => filters[key].trim() !== "");
}

export function countActiveFilters(filters: IssueFilters): number {
  return FILTER_PARAM_KEYS.reduce(
    (count, key) => (filters[key].trim() ? count + 1 : count),
    0,
  );
}

/** Case-insensitive client-side filter used by both screens. */
export function filterIssues(
  issues: readonly IssueSummary[],
  filters: IssueFilters,
): IssueSummary[] {
  const needle = filters.q.trim().toLowerCase();
  const priority = filters.priority.trim().toLowerCase();
  const type = filters.type.trim().toLowerCase();

  return issues.filter((issue) => {
    if (needle) {
      const haystack = `${issue.key} ${issue.title}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    if (priority && issue.priority !== priority) return false;
    if (type && issue.type !== type) return false;
    if (filters.label && !issue.labels.some((label) => label.id === filters.label)) {
      return false;
    }
    if (filters.assignee) {
      if (filters.assignee === "unassigned") {
        if (issue.assignee) return false;
      } else if (issue.assignee?.id !== filters.assignee) {
        return false;
      }
    }
    if (filters.sprint) {
      if (filters.sprint === "none") {
        if (issue.sprint_id) return false;
      } else if (issue.sprint_id !== filters.sprint) {
        return false;
      }
    }
    return true;
  });
}

/** Sum story points, treating null/undefined as 0. */
export function sumPoints(issues: readonly IssueSummary[]): number {
  return issues.reduce((total, issue) => total + (issue.story_points ?? 0), 0);
}
