import { PRIORITIES } from "@/lib/issue-meta";
import type { IssueSummary, Priority, Project } from "@/types";

import type {
  WorkFilters,
  WorkTab,
  WorkTabMeta,
  WorkspaceIssue,
  WorkspaceIssueQuery,
} from "../types";

export const WORK_TABS: WorkTabMeta[] = [
  {
    value: "assigned",
    label: "Assigned to me",
    description: "Issues currently assigned to you across every project.",
  },
  {
    value: "created",
    label: "Created by me",
    description: "Issues you reported across every project.",
  },
  {
    value: "watching",
    label: "Watching",
    description: "Issues you follow. Watching is managed per issue.",
  },
  {
    value: "recent",
    label: "Recently updated",
    description: "The most recently touched issues in the workspace.",
  },
];

export function workTabLabel(tab: WorkTab): string {
  return WORK_TABS.find((item) => item.value === tab)?.label ?? "My Work";
}

const TERMINAL = new Set(["done", "canceled"]);

export function isTerminal(issue: Pick<IssueSummary, "status">): boolean {
  return TERMINAL.has(issue.status?.category ?? "");
}

export function isOpen(issue: Pick<IssueSummary, "status">): boolean {
  return !isTerminal(issue);
}

/** The base assignee/reporter constraint implied by the active tab. */
export function tabBaseFilters(tab: WorkTab): WorkspaceIssueQuery {
  switch (tab) {
    case "assigned":
      return { assignee: "me" };
    case "created":
      return { reporter: "me" };
    case "watching":
      // The API exposes no watcher filter; handled as an explicit empty state.
      return {};
    case "recent":
    default:
      return {};
  }
}

/** Merge the tab constraint with the user's URL-driven filters. */
export function buildProjectFilters(
  tab: WorkTab,
  filters: WorkFilters,
  limit: number,
): WorkspaceIssueQuery {
  const query: WorkspaceIssueQuery = {
    ...tabBaseFilters(tab),
    status: filters.status,
    priority: filters.priority?.length ? filters.priority : undefined,
    type: filters.type?.length ? filters.type : undefined,
    sprint: filters.sprint,
    due: filters.due,
    q: filters.q,
    sort: "-updated_at",
    limit,
  };
  return query;
}

/** Annotate issue summaries with their project for cross-project rendering. */
export function annotateIssues(
  issues: IssueSummary[],
  project: Project,
): WorkspaceIssue[] {
  return issues.map((issue) => ({
    ...issue,
    projectKey: project.key,
    projectName: project.name,
    projectIcon: project.icon,
  }));
}

function time(value: string): number {
  const t = Date.parse(value);
  return Number.isNaN(t) ? 0 : t;
}

/** Newest-updated first; due-date ascending breaks ties for due views. */
export function sortIssues(issues: WorkspaceIssue[]): WorkspaceIssue[] {
  return [...issues].sort((a, b) => {
    const byUpdated = time(b.updated_at) - time(a.updated_at);
    if (byUpdated !== 0) return byUpdated;
    if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
    if (a.due_date) return -1;
    if (b.due_date) return 1;
    return 0;
  });
}

/** Sort key for the priority column: 0 is most urgent, unknown values last. */
export function priorityRank(priority: Priority): number {
  const index = PRIORITIES.indexOf(priority);
  return index === -1 ? PRIORITIES.length : index;
}

/** Sort key for the due column; `undefined` puts issues without a date last. */
export function dueSortValue(issue: Pick<IssueSummary, "due_date">): number | undefined {
  return issue.due_date ? time(issue.due_date) : undefined;
}

/** Sort key for the updated column (epoch milliseconds). */
export function updatedSortValue(issue: Pick<IssueSummary, "updated_at">): number {
  return time(issue.updated_at);
}

/** Deduplicate merged issues by id, keeping the first occurrence. */
export function dedupeIssues(issues: WorkspaceIssue[]): WorkspaceIssue[] {
  const seen = new Set<string>();
  const out: WorkspaceIssue[] = [];
  for (const issue of issues) {
    if (seen.has(issue.id)) continue;
    seen.add(issue.id);
    out.push(issue);
  }
  return out;
}
