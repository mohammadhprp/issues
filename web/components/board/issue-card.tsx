"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CheckSquare,
  GitPullRequest,
  GripVertical,
  Timer,
} from "lucide-react";
import * as React from "react";

import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { labelColor } from "@/components/issues/labels";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { IssueSummary, Label, Member, ProjectStatus, Sprint } from "@/types";

import { IssueQuickActions } from "./issue-quick-actions";

export interface IssueCardProps {
  issue: IssueSummary;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  sprints: Map<string, Sprint>;
  onOpen: (issue: IssueSummary) => void;
  onStatusChange: (issue: IssueSummary, status: ProjectStatus) => void;
  onAssigneeChange: (issue: IssueSummary, userId: string | null) => void;
  onLabelsChange: (issue: IssueSummary, labelIds: string[]) => void;
}

interface IssueCardViewProps extends IssueCardProps {
  draggable?: boolean;
  overlay?: boolean;
  dragHandleProps?: {
    attributes: ReturnType<typeof useSortable>["attributes"];
    listeners: ReturnType<typeof useSortable>["listeners"];
  };
  setNodeRef?: (node: HTMLElement | null) => void;
  style?: React.CSSProperties;
  isDragging?: boolean;
}

/** Presentational issue card shared by the sortable card and the drag overlay. */
function IssueCardView({
  issue,
  statuses,
  members,
  labels,
  sprints,
  onOpen,
  onStatusChange,
  onAssigneeChange,
  onLabelsChange,
  draggable = false,
  overlay = false,
  dragHandleProps,
  setNodeRef,
  style,
  isDragging = false,
}: IssueCardViewProps) {
  const sprint = issue.sprint_id ? sprints.get(issue.sprint_id) : undefined;

  return (
    <article
      ref={setNodeRef}
      style={style}
      onClick={() => onOpen(issue)}
      className={cn(
        "group/card relative flex flex-col gap-1.5 rounded-md border border-border bg-card p-2.5 shadow-sm transition-colors",
        overlay ? "cursor-grabbing shadow-lg ring-1 ring-ring" : "hover:border-muted-foreground/40",
        isDragging && "opacity-40",
        overlay && "w-[260px]",
      )}
    >
      <div className="flex items-start gap-1.5">
        {draggable ? (
          <button
            type="button"
            aria-label="Drag to reorder"
            {...dragHandleProps?.attributes}
            {...dragHandleProps?.listeners}
            onClick={(event) => event.stopPropagation()}
            className="mt-0.5 flex size-4 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/card:opacity-100 active:cursor-grabbing"
          >
            <GripVertical className="size-3.5" />
          </button>
        ) : null}

        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen(issue);
          }}
          className="min-w-0 flex-1 text-left outline-none focus-visible:underline"
        >
          <span className="flex items-center gap-1.5">
            <TypeIcon type={issue.type} />
            <IssueKey issueKey={issue.key} muted />
          </span>
          <span className="mt-1 line-clamp-2 block text-sm font-medium leading-snug text-card-foreground">
            {issue.title}
          </span>
        </button>

        <PriorityBadge priority={issue.priority} variant="icon" />
      </div>

      {issue.labels.length > 0 ? (
        <div className="flex flex-wrap gap-1 pl-0.5">
          {issue.labels.slice(0, 4).map((label) => (
            <Badge key={label.id} variant="outline" className="gap-1">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: labelColor(label.color) }}
                aria-hidden
              />
              <span className="max-w-[88px] truncate">{label.name}</span>
            </Badge>
          ))}
          {issue.labels.length > 4 ? (
            <Badge variant="muted">+{issue.labels.length - 4}</Badge>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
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

          {sprint ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
                  <Timer className="size-3 shrink-0" aria-hidden />
                  <span className="max-w-[80px] truncate">{sprint.name}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent>Sprint: {sprint.name}</TooltipContent>
            </Tooltip>
          ) : null}

          {issue.subtask_total > 0 ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex items-center gap-1 text-2xs tabular-nums text-muted-foreground">
                  <CheckSquare className="size-3" aria-hidden />
                  {issue.subtask_done}/{issue.subtask_total}
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {issue.subtask_done} of {issue.subtask_total} subtasks done
              </TooltipContent>
            </Tooltip>
          ) : null}

          {issue.code_links_count > 0 ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex items-center gap-1 text-2xs text-muted-foreground">
                  <GitPullRequest className="size-3" aria-hidden />
                  {issue.code_links_count}
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {issue.code_links_count} linked pull/merge request
                {issue.code_links_count === 1 ? "" : "s"}
              </TooltipContent>
            </Tooltip>
          ) : null}
        </div>

        {!overlay ? (
          <IssueQuickActions
            issue={issue}
            statuses={statuses}
            members={members}
            labels={labels}
            onStatusChange={(status) => onStatusChange(issue, status)}
            onAssigneeChange={(userId) => onAssigneeChange(issue, userId)}
            onLabelsChange={(labelIds) => onLabelsChange(issue, labelIds)}
            className="opacity-0 transition-opacity focus-within:opacity-100 group-hover/card:opacity-100"
          />
        ) : null}
      </div>
    </article>
  );
}

/** Sortable board card. */
function IssueCard(props: IssueCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: props.issue.id, data: { type: "issue" } });

  return (
    <IssueCardView
      {...props}
      draggable
      setNodeRef={setNodeRef}
      isDragging={isDragging}
      dragHandleProps={{ attributes, listeners }}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
    />
  );
}

/** Non-interactive card used inside the drag overlay. */
function IssueCardPreview(props: IssueCardProps) {
  return <IssueCardView {...props} overlay />;
}

export { IssueCard, IssueCardPreview };
