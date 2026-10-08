"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getStatusMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";
import type { IssueSummary, Label, Member, ProjectStatus, Sprint } from "@/types";

import { sumPoints } from "@/features/board/lib/filters";
import { IssueCard } from "./issue-card";

export interface BoardColumnProps {
  status: ProjectStatus;
  issues: IssueSummary[];
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  sprints: Map<string, Sprint>;
  filtersActive: boolean;
  onOpen: (issue: IssueSummary) => void;
  onStatusChange: (issue: IssueSummary, status: ProjectStatus) => void;
  onAssigneeChange: (issue: IssueSummary, userId: string | null) => void;
  onLabelsChange: (issue: IssueSummary, labelIds: string[]) => void;
  onQuickCreate: (status: ProjectStatus) => void;
}

/** A single configurable board column with a droppable, sortable issue list. */
function BoardColumn({
  status,
  issues,
  statuses,
  members,
  labels,
  sprints,
  filtersActive,
  onOpen,
  onStatusChange,
  onAssigneeChange,
  onLabelsChange,
  onQuickCreate,
}: BoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: status.id,
    data: { type: "column", statusId: status.id },
  });
  const meta = getStatusMeta(status.category);
  const points = sumPoints(issues);

  return (
    <section
      aria-label={`${status.name} column`}
      className="flex h-full w-[280px] shrink-0 flex-col rounded-lg border border-border bg-muted/40"
    >
      <header className="flex items-center gap-2 px-2.5 py-2">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: meta.color }}
          aria-hidden
        />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {status.name}
        </h2>
        <span className="rounded bg-background px-1.5 py-0.5 text-2xs font-medium tabular-nums text-muted-foreground">
          {issues.length}
        </span>
        {points > 0 ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="rounded bg-background px-1.5 py-0.5 text-2xs font-semibold tabular-nums text-muted-foreground">
                {points} pt
              </span>
            </TooltipTrigger>
            <TooltipContent>{points} story points in this column</TooltipContent>
          </Tooltip>
        ) : null}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Create issue in ${status.name}`}
              onClick={() => onQuickCreate(status)}
              className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Plus className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Create issue in {status.name}</TooltipContent>
        </Tooltip>
      </header>

      <div
        ref={setNodeRef}
        className={cn(
          "flex min-h-[120px] flex-1 flex-col gap-2 overflow-y-auto rounded-b-lg px-2 pb-2 transition-colors",
          isOver && "bg-accent/50",
        )}
      >
        <SortableContext
          items={issues.map((issue) => issue.id)}
          strategy={verticalListSortingStrategy}
        >
          {issues.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              statuses={statuses}
              members={members}
              labels={labels}
              sprints={sprints}
              onOpen={onOpen}
              onStatusChange={onStatusChange}
              onAssigneeChange={onAssigneeChange}
              onLabelsChange={onLabelsChange}
            />
          ))}
        </SortableContext>

        {issues.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
            {filtersActive ? "No issues match these filters." : "No issues yet."}
          </p>
        ) : null}
      </div>
    </section>
  );
}

export { BoardColumn };
