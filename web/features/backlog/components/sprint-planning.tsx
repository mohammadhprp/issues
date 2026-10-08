"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { Timer } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import type { IssueSummary, Label, Member, ProjectStatus, Sprint } from "@/types";

import { sumPoints } from "@/features/board/lib/filters";
import type { IssueFilters } from "@/features/board/lib/filters";
import { filterIssues } from "@/features/board/lib/filters";
import { sprintSelectOptions } from "@/features/sprints/lib";
import { BacklogRow } from "./backlog-row";

export interface SprintPlanningProps {
  sprints: Sprint[];
  issues: IssueSummary[];
  filters: IssueFilters;
  selectedSprintId: string | null;
  onSelectSprint: (sprintId: string) => void;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  onOpen: (issue: IssueSummary) => void;
  onStatusChange: (issue: IssueSummary, status: ProjectStatus) => void;
  onAssigneeChange: (issue: IssueSummary, userId: string | null) => void;
  onLabelsChange: (issue: IssueSummary, labelIds: string[]) => void;
  onMoveToSprint: (sprintId: string, issueIds: string[]) => void;
  onMoveToBacklog: (issueIds: string[]) => void;
}

const BACKLOG_DROP = "plan:backlog";
const SPRINT_DROP = "plan:sprint";

function PlanningPane({
  dropId,
  title,
  subtitle,
  issues,
  emptyText,
  statuses,
  members,
  labels,
  onOpen,
  onStatusChange,
  onAssigneeChange,
  onLabelsChange,
}: {
  dropId: string;
  title: string;
  subtitle: string;
  issues: IssueSummary[];
  emptyText: string;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  onOpen: (issue: IssueSummary) => void;
  onStatusChange: (issue: IssueSummary, status: ProjectStatus) => void;
  onAssigneeChange: (issue: IssueSummary, userId: string | null) => void;
  onLabelsChange: (issue: IssueSummary, labelIds: string[]) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dropId, data: { type: "pane" } });
  const points = sumPoints(issues);

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-border bg-card">
      <header className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {title}
        </h3>
        <span className="text-2xs text-muted-foreground">{subtitle}</span>
        <span className="rounded bg-background px-1.5 py-0.5 text-2xs font-medium tabular-nums text-muted-foreground">
          {issues.length}
        </span>
        <Badge variant="muted" className="tabular-nums">
          {points} pt
        </Badge>
      </header>
      <div
        ref={setNodeRef}
        className={cn(
          "min-h-[120px] flex-1 overflow-y-auto transition-colors",
          isOver && "bg-accent/50",
        )}
      >
        {issues.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-muted-foreground">
            {emptyText}
          </p>
        ) : (
          issues.map((issue) => (
            <BacklogRow
              key={issue.id}
              issue={issue}
              statuses={statuses}
              members={members}
              labels={labels}
              selected={false}
              selectable={false}
              onSelectedChange={() => undefined}
              onOpen={onOpen}
              onStatusChange={onStatusChange}
              onAssigneeChange={onAssigneeChange}
              onLabelsChange={onLabelsChange}
            />
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Self-contained Sprint Planning 2-pane view (spec §11, workflow B): backlog on
 * the left, the selected sprint on the right, with live point totals.
 */
function SprintPlanning({
  sprints,
  issues,
  filters,
  selectedSprintId,
  onSelectSprint,
  statuses,
  members,
  labels,
  onOpen,
  onStatusChange,
  onAssigneeChange,
  onLabelsChange,
  onMoveToSprint,
  onMoveToBacklog,
}: SprintPlanningProps) {
  const selectableSprints = React.useMemo(
    () => sprints.filter((sprint) => sprint.status !== "completed"),
    [sprints],
  );

  const activeSprint = React.useMemo(
    () => selectableSprints.find((sprint) => sprint.status === "active") ?? null,
    [selectableSprints],
  );

  const selectedSprint = React.useMemo(
    () =>
      selectableSprints.find((sprint) => sprint.id === selectedSprintId) ??
      activeSprint ??
      selectableSprints[0] ??
      null,
    [activeSprint, selectableSprints, selectedSprintId],
  );

  const [activeIssue, setActiveIssue] = React.useState<IssueSummary | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const filtered = React.useMemo(() => filterIssues(issues, filters), [issues, filters]);

  const backlogIssues = React.useMemo(
    () => filtered.filter((issue) => !issue.sprint_id),
    [filtered],
  );

  const sprintIssues = React.useMemo(
    () =>
      selectedSprint
        ? filtered.filter((issue) => issue.sprint_id === selectedSprint.id)
        : [],
    [filtered, selectedSprint],
  );

  function handleDragEnd(event: DragEndEvent) {
    setActiveIssue(null);
    if (!event.over) return;
    const issueId = String(event.active.id);
    const target = String(event.over.id);
    if (target === SPRINT_DROP && selectedSprint) {
      onMoveToSprint(selectedSprint.id, [issueId]);
    } else if (target === BACKLOG_DROP) {
      onMoveToBacklog([issueId]);
    }
  }

  function handleDragStart(event: DragStartEvent) {
    const issue = issues.find((item) => item.id === String(event.active.id)) ?? null;
    setActiveIssue(issue);
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-3 py-2">
        <Timer className="size-4 text-muted-foreground" aria-hidden />
        <span className="text-sm font-medium text-foreground">Sprint planning</span>
        {selectableSprints.length > 0 ? (
          <SearchableSelect
            value={selectedSprint?.id ?? null}
            onValueChange={(value) => value && onSelectSprint(value)}
            options={sprintSelectOptions(selectableSprints)}
            placeholder="Select a sprint"
            searchPlaceholder="Search sprints…"
            aria-label="Select sprint"
            className="h-8 w-56 text-sm"
          />
        ) : (
          <span className="text-xs text-muted-foreground">
            No planned sprints yet — create one to start planning.
          </span>
        )}
        <span className="ml-auto text-2xs text-muted-foreground">
          Drag issues between panes. Totals update instantly.
        </span>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveIssue(null)}
      >
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
          <PlanningPane
            dropId={BACKLOG_DROP}
            title="Backlog"
            subtitle="Unscheduled"
            issues={backlogIssues}
            emptyText="No unscheduled issues match the filters."
            statuses={statuses}
            members={members}
            labels={labels}
            onOpen={onOpen}
            onStatusChange={onStatusChange}
            onAssigneeChange={onAssigneeChange}
            onLabelsChange={onLabelsChange}
          />
          <PlanningPane
            dropId={SPRINT_DROP}
            title={selectedSprint?.name ?? "Sprint"}
            subtitle={selectedSprint ? selectedSprint.status : "No sprint selected"}
            issues={sprintIssues}
            emptyText="Drag backlog issues here to plan this sprint."
            statuses={statuses}
            members={members}
            labels={labels}
            onOpen={onOpen}
            onStatusChange={onStatusChange}
            onAssigneeChange={onAssigneeChange}
            onLabelsChange={onLabelsChange}
          />
        </div>

        <DragOverlay dropAnimation={null}>
          {activeIssue ? (
            <div className="w-[420px] max-w-[80vw] rounded-md border border-border bg-popover px-3 py-2 text-sm font-medium text-popover-foreground shadow-lg">
              <span className="mr-2 font-mono text-xs text-muted-foreground">
                {activeIssue.key}
              </span>
              <span className="truncate">{activeIssue.title}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

export { SprintPlanning };
