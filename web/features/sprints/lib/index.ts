import { format, isValid, parseISO } from "date-fns";

import type { SearchableSelectOption } from "@/components/ui/searchable-select";
import { ApiError } from "@/lib/api/client";
import type { IssueSummary, Member, Sprint } from "@/types";

/**
 * Sprint presentation + metric helpers.
 *
 * Metrics follow spec §58:
 *   sprint completion = completed_points / committed_points * 100
 *   carry over        = issue assigned to a sprint but not terminal when it closed
 * Zero committed points must be handled gracefully (never divide by zero).
 */

/** `completed_points / committed_points * 100`, clamped to [0, 100]. */
export function completionPercent(
  committed: number,
  completed: number,
): number {
  if (!Number.isFinite(committed) || committed <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((completed / committed) * 100)));
}

/** Percentage of a part against a whole, clamped to [0, 100]. */
export function ratioPercent(part: number, whole: number): number {
  if (!Number.isFinite(whole) || whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
}

/** Coerce a possibly-null numeric API field to a finite number. */
export function pointsValue(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Render story points compactly: `8` not `8.0`, but `2.5` stays `2.5`. */
export function formatPoints(value: number | null | undefined): string {
  const n = pointsValue(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** Sum of story points across issues. */
export function sumStoryPoints(issues: IssueSummary[]): number {
  return issues.reduce((total, issue) => total + pointsValue(issue.story_points), 0);
}

/** One assignee bucket in a sprint's story-point breakdown. */
export interface AssigneePoints {
  /** Stable key: the assignee's user id, or `"unassigned"`. */
  key: string;
  /** Resolved assignee, or `null` for the unassigned bucket. */
  user: IssueSummary["assignee"];
  name: string;
  points: number;
  issueCount: number;
}

const UNASSIGNED_KEY = "unassigned";

/**
 * Aggregate story points (null → 0) and issue counts per assignee.
 *
 * Assigned members come first, sorted by points desc (then issue count desc,
 * then name); the unassigned bucket is always returned last when present. Member
 * names are used as a fallback when the embedded assignee has no name yet.
 */
export function storyPointsByAssignee(
  issues: readonly IssueSummary[],
  members: readonly Member[] = [],
): AssigneePoints[] {
  const byId = new Map<string, AssigneePoints>();

  for (const issue of issues) {
    const key = issue.assignee?.id ?? UNASSIGNED_KEY;
    const current = byId.get(key);
    if (current) {
      current.points += pointsValue(issue.story_points);
      current.issueCount += 1;
      continue;
    }
    const member = members.find((item) => item.user_id === key);
    byId.set(key, {
      key,
      user: issue.assignee,
      name: issue.assignee?.name ?? member?.name ?? "Unassigned",
      points: pointsValue(issue.story_points),
      issueCount: 1,
    });
  }

  const entries = [...byId.values()];
  const assigned = entries
    .filter((entry) => entry.key !== UNASSIGNED_KEY)
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.issueCount - a.issueCount ||
        a.name.localeCompare(b.name),
    );
  const unassigned = entries.find((entry) => entry.key === UNASSIGNED_KEY);
  return unassigned ? [...assigned, unassigned] : assigned;
}

const TERMINAL_CATEGORIES = new Set(["done", "canceled"]);

/** A status category is terminal when it is done or canceled. */
export function isTerminalCategory(
  category: string | null | undefined,
): boolean {
  return category ? TERMINAL_CATEGORIES.has(category) : false;
}

/** An issue is unfinished while its status is not terminal. */
export function isUnfinished(issue: IssueSummary): boolean {
  return !isTerminalCategory(issue.status?.category);
}

/**
 * Normalize an API date/RFC3339-timestamp to `YYYY-MM-DD` for date inputs.
 * We slice rather than `parseISO` so a UTC-midnight timestamp never shifts a
 * day in negative-offset timezones.
 */
export function toDateInput(value: string | null | undefined): string | null {
  if (!value) return null;
  const iso = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

/** Format a sprint date (date-only) for display, timezone-safe. */
export function formatSprintDate(value: string | null | undefined): string {
  const iso = toDateInput(value);
  if (!iso) return "—";
  const date = parseISO(iso);
  return isValid(date) ? format(date, "d MMM yyyy") : iso;
}

/** Human-readable sprint duration, e.g. `26 Aug – 8 Sep 2026`. */
export function formatSprintRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  if (!start && !end) return "No dates set";
  if (start && !end) return `From ${formatSprintDate(start)}`;
  if (!start && end) return `Until ${formatSprintDate(end)}`;
  return `${formatSprintDate(start)} – ${formatSprintDate(end)}`;
}

export interface GroupedSprints {
  active: Sprint[];
  planned: Sprint[];
  completed: Sprint[];
}

function sprintTime(sprint: Sprint): number {
  const value = sprint.start_date ?? sprint.created_at;
  const date = parseISO(value);
  return isValid(date) ? date.getTime() : 0;
}

/** Split sprints by status, each group ordered by start date. */
export function groupSprints(sprints: Sprint[]): GroupedSprints {
  const groups: GroupedSprints = { active: [], planned: [], completed: [] };
  for (const sprint of sprints) {
    if (sprint.status === "active") groups.active.push(sprint);
    else if (sprint.status === "completed") groups.completed.push(sprint);
    else groups.planned.push(sprint);
  }
  groups.active.sort((a, b) => sprintTime(a) - sprintTime(b));
  groups.planned.sort((a, b) => sprintTime(a) - sprintTime(b));
  groups.completed.sort((a, b) => sprintTime(b) - sprintTime(a));
  return groups;
}

/** Human-readable label for a sprint status. */
const SPRINT_STATUS_LABEL: Record<Sprint["status"], string> = {
  active: "Active",
  planned: "Planned",
  completed: "Completed",
};

/**
 * Options for a sprint picker. Only sprints that can still receive work are
 * offered — active and planned, never completed. Active sprints come first,
 * each labelled `Sprint 4 · Planned` with its date range as the description.
 */
export function sprintSelectOptions(sprints: Sprint[]): SearchableSelectOption[] {
  const { active, planned } = groupSprints(sprints);
  const toOption = (sprint: Sprint): SearchableSelectOption => ({
    value: sprint.id,
    label: `${sprint.name} · ${SPRINT_STATUS_LABEL[sprint.status]}`,
    description: formatSprintRange(sprint.start_date, sprint.end_date),
    group: sprint.status === "active" ? "Active" : "Planned",
    keywords: [sprint.name, sprint.status, sprint.goal ?? ""],
  });
  return [...active.map(toOption), ...planned.map(toOption)];
}

/** Extract a human message from an unknown error for inline display/toasts. */
export function errorMessage(
  error: unknown,
  fallback = "Something went wrong.",
): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** Whether an unknown error carries a specific API error code. */
export function isApiErrorCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}

/** Pluralize a count with a singular/plural noun. */
export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}
