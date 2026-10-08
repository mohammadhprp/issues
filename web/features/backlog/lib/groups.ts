import type { IssueSummary, Sprint } from "@/types";

import { sumPoints } from "@/features/board/lib/filters";

export interface BacklogGroup {
  /** Unique, stable droppable id. */
  id: string;
  title: string;
  subtitle?: string;
  kind: "backlog" | "epic" | "sprint";
  /** Sprint to assign when dropping here; `null` means "move to backlog". */
  dropSprintId: string | null;
  sprint?: Sprint;
  epic?: IssueSummary;
  issues: IssueSummary[];
  points: number;
}

function sprintSubtitle(sprint: Sprint): string {
  if (sprint.status === "active") return "Active sprint";
  if (sprint.status === "planned") return "Planned sprint";
  return "Completed sprint";
}

function makeGroup(
  group: Omit<BacklogGroup, "points">,
): BacklogGroup {
  return { ...group, points: sumPoints(group.issues) };
}

/**
 * Group the project's issues into the canonical backlog queue:
 * Epics → Unscheduled backlog → Future sprints → Active sprint.
 *
 * When `groupByEpic` is on, unscheduled work is nested under its epic instead.
 */
export function buildBacklogGroups(
  issues: readonly IssueSummary[],
  sprints: readonly Sprint[],
  groupByEpic: boolean,
): BacklogGroup[] {
  const epics = issues.filter((issue) => issue.type === "epic" && !issue.sprint_id);
  const unscheduled = issues.filter(
    (issue) => !issue.sprint_id && issue.type !== "epic",
  );
  const scheduled = issues.filter((issue) => issue.sprint_id);

  const groups: BacklogGroup[] = [];

  if (groupByEpic) {
    const epicIndex = new Map<string, IssueSummary>();
    for (const issue of issues) {
      if (issue.type === "epic") epicIndex.set(issue.id, issue);
    }

    const byEpic = new Map<string | null, IssueSummary[]>();
    for (const issue of unscheduled) {
      const key = issue.epic_id ?? null;
      const list = byEpic.get(key) ?? [];
      list.push(issue);
      byEpic.set(key, list);
    }

    const epicKeys = [...byEpic.keys()].sort((a, b) => {
      if (a === null) return 1;
      if (b === null) return -1;
      const left = epicIndex.get(a);
      const right = epicIndex.get(b);
      return (left?.key ?? "").localeCompare(right?.key ?? "");
    });

    for (const key of epicKeys) {
      const epic = key ? epicIndex.get(key) : undefined;
      const list = byEpic.get(key) ?? [];
      groups.push(
        makeGroup({
          id: `epic:${key ?? "none"}`,
          title: epic ? `${epic.key} · ${epic.title}` : "No epic",
          subtitle: epic ? "Epic" : "Unscheduled work without an epic",
          kind: epic ? "epic" : "backlog",
          dropSprintId: null,
          epic,
          issues: list,
        }),
      );
    }
  } else {
    groups.push(
      makeGroup({
        id: "epics",
        title: "Epics",
        subtitle: "Top-level work not yet scheduled",
        kind: "epic",
        dropSprintId: null,
        issues: epics,
      }),
    );
    groups.push(
      makeGroup({
        id: "unscheduled",
        title: "Unscheduled backlog",
        subtitle: "Not assigned to a sprint",
        kind: "backlog",
        dropSprintId: null,
        issues: unscheduled,
      }),
    );
  }

  const sprintOrder: Record<Sprint["status"], number> = {
    active: 0,
    planned: 1,
    completed: 2,
  };
  const orderedSprints = [...sprints].sort((a, b) => {
    const byStatus = sprintOrder[a.status] - sprintOrder[b.status];
    if (byStatus !== 0) return byStatus;
    return (a.start_date ?? "").localeCompare(b.start_date ?? "");
  });

  for (const sprint of orderedSprints) {
    const list = scheduled.filter((issue) => issue.sprint_id === sprint.id);
    groups.push(
      makeGroup({
        id: `sprint:${sprint.id}`,
        title: sprint.name,
        subtitle: sprintSubtitle(sprint),
        kind: "sprint",
        dropSprintId: sprint.id,
        sprint,
        issues: list,
      }),
    );
  }

  return groups;
}
