"use client";

import { useDroppable } from "@dnd-kit/core";
import { ChevronDown, ChevronRight, Timer } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { IssueSummary, Label, Member, ProjectStatus } from "@/types";

import type { BacklogGroup } from "../lib/groups";
import { BacklogRow } from "./backlog-row";
import { StoryPointsByMember } from "./story-points-by-member";

export interface BacklogGroupViewProps {
  group: BacklogGroup;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  selectedIds: Set<string>;
  onSelectedChange: (issueId: string, checked: boolean) => void;
  onOpen: (issue: IssueSummary) => void;
  onStatusChange: (issue: IssueSummary, status: ProjectStatus) => void;
  onAssigneeChange: (issue: IssueSummary, userId: string | null) => void;
  onLabelsChange: (issue: IssueSummary, labelIds: string[]) => void;
  /** Optional inline quick-create control rendered above the rows. */
  quickCreate?: React.ReactNode;
  /** Sprint issues are refreshing in the background. */
  issuesLoading?: boolean;
  draggableRows?: boolean;
}

/** A droppable backlog group (epic, unscheduled backlog or sprint). */
function BacklogGroupView({
  group,
  statuses,
  members,
  labels,
  selectedIds,
  onSelectedChange,
  onOpen,
  onStatusChange,
  onAssigneeChange,
  onLabelsChange,
  quickCreate,
  issuesLoading = false,
  draggableRows = true,
}: BacklogGroupViewProps) {
  const [collapsed, setCollapsed] = React.useState(
    group.kind === "sprint" && group.sprint?.status === "completed",
  );

  const { setNodeRef, isOver } = useDroppable({
    id: group.id,
    data: { type: "group", dropSprintId: group.dropSprintId },
  });

  const selectable = group.issues;

  return (
    <section
      aria-label={group.title}
      className={cn(
        "overflow-hidden rounded-lg border border-border bg-card transition-colors",
        isOver && "ring-1 ring-ring",
      )}
    >
      <header className="flex items-center gap-2 border-b border-border bg-muted/40 px-2.5 py-2">
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? `Expand ${group.title}` : `Collapse ${group.title}`}
          className="flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5" />
          ) : (
            <ChevronDown className="size-3.5" />
          )}
        </button>

        {group.kind === "sprint" ? (
          <Timer className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        ) : null}

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold text-foreground">{group.title}</h2>
          {group.subtitle ? (
            <p className="truncate text-2xs text-muted-foreground">{group.subtitle}</p>
          ) : null}
        </div>

        <span className="rounded bg-background px-1.5 py-0.5 text-2xs font-medium tabular-nums text-muted-foreground">
          {group.issues.length}
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="rounded bg-background px-1.5 py-0.5 text-2xs font-semibold tabular-nums text-muted-foreground">
              {group.points} pt
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {group.points} story points across {group.issues.length} issue
            {group.issues.length === 1 ? "" : "s"}
          </TooltipContent>
        </Tooltip>
        {group.kind === "sprint" && group.sprint ? (
          <StoryPointsByMember
            issues={group.issues}
            members={members}
            loading={issuesLoading}
          />
        ) : null}
        {group.kind === "sprint" && group.sprint ? (
          <Badge
            variant={
              group.sprint.status === "active"
                ? "success"
                : group.sprint.status === "planned"
                  ? "muted"
                  : "outline"
            }
          >
            {group.sprint.status}
          </Badge>
        ) : null}
      </header>

      {!collapsed ? (
        <div ref={setNodeRef} className="min-h-[44px]">
          {quickCreate}
          {selectable.length === 0 ? (
            <p className="px-3 py-4 text-xs text-muted-foreground">
              {group.kind === "sprint"
                ? "Drag issues here to plan this sprint."
                : "No issues in this group."}
            </p>
          ) : (
            selectable.map((issue) => (
              <BacklogRow
                key={issue.id}
                issue={issue}
                statuses={statuses}
                members={members}
                labels={labels}
                selected={selectedIds.has(issue.id)}
                onSelectedChange={(checked) => onSelectedChange(issue.id, checked)}
                onOpen={onOpen}
                onStatusChange={onStatusChange}
                onAssigneeChange={onAssigneeChange}
                onLabelsChange={onLabelsChange}
                draggable={draggableRows}
              />
            ))
          )}
        </div>
      ) : (
        <div ref={setNodeRef} className="h-0" />
      )}
    </section>
  );
}

export { BacklogGroupView };
