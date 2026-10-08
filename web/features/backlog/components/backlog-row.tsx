"use client";

import { useDraggable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";

import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { UserAvatar } from "@/components/domain/user-avatar";
import { IssueQuickActions } from "@/components/board/issue-quick-actions";
import { labelColor } from "@/components/issues/labels";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { IssueSummary, Label, Member, ProjectStatus } from "@/types";

export interface BacklogRowProps {
  issue: IssueSummary;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  selected: boolean;
  onSelectedChange: (checked: boolean) => void;
  onOpen: (issue: IssueSummary) => void;
  onStatusChange: (issue: IssueSummary, status: ProjectStatus) => void;
  onAssigneeChange: (issue: IssueSummary, userId: string | null) => void;
  onLabelsChange: (issue: IssueSummary, labelIds: string[]) => void;
  draggable?: boolean;
  selectable?: boolean;
}

/** Dense, selectable backlog row. Drag the handle to move it into a sprint. */
function BacklogRow({
  issue,
  statuses,
  members,
  labels,
  selected,
  onSelectedChange,
  onOpen,
  onStatusChange,
  onAssigneeChange,
  onLabelsChange,
  draggable = true,
  selectable = true,
}: BacklogRowProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: issue.id,
    data: { type: "issue" },
    disabled: !draggable,
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "group/row flex items-center gap-2 border-b border-border/60 px-2 py-1.5 last:border-b-0 hover:bg-accent/40",
        selected && "bg-accent/50",
        isDragging && "opacity-40",
      )}
    >
      {draggable ? (
        <button
          type="button"
          aria-label={`Drag ${issue.key} to a sprint`}
          {...attributes}
          {...listeners}
          className="flex size-5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/row:opacity-100 active:cursor-grabbing"
        >
          <GripVertical className="size-3.5" />
        </button>
      ) : (
        <span className="w-5 shrink-0" />
      )}

      <Checkbox
        checked={selected}
        onCheckedChange={(value) => onSelectedChange(value === true)}
        aria-label={`Select ${issue.key}`}
        className={cn("shrink-0", !selectable && "invisible")}
        tabIndex={selectable ? undefined : -1}
        aria-hidden={!selectable}
      />

      <TypeIcon type={issue.type} />

      <button
        type="button"
        onClick={() => onOpen(issue)}
        className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:underline"
      >
        <IssueKey issueKey={issue.key} muted className="shrink-0" />
        <span className="truncate text-sm text-foreground">{issue.title}</span>
      </button>

      <div className="hidden items-center gap-1 lg:flex">
        {issue.labels.slice(0, 2).map((label) => (
          <Badge key={label.id} variant="outline" className="gap-1">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: labelColor(label.color) }}
              aria-hidden
            />
            <span className="max-w-[80px] truncate">{label.name}</span>
          </Badge>
        ))}
        {issue.labels.length > 2 ? (
          <Badge variant="muted">+{issue.labels.length - 2}</Badge>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <PriorityBadge priority={issue.priority} variant="icon" />
        {issue.story_points != null ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-muted px-1 text-2xs font-semibold tabular-nums text-muted-foreground">
                {issue.story_points}
              </span>
            </TooltipTrigger>
            <TooltipContent>Story points</TooltipContent>
          </Tooltip>
        ) : null}
        <UserAvatar user={issue.assignee} size="xs" />
        <IssueQuickActions
          issue={issue}
          statuses={statuses}
          members={members}
          labels={labels}
          onStatusChange={(status) => onStatusChange(issue, status)}
          onAssigneeChange={(userId) => onAssigneeChange(issue, userId)}
          onLabelsChange={(labelIds) => onLabelsChange(issue, labelIds)}
          className="opacity-0 transition-opacity focus-within:opacity-100 group-hover/row:opacity-100"
        />
      </div>
    </div>
  );
}

export { BacklogRow };
