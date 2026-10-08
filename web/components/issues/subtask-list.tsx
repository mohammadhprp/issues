"use client";

import { CornerDownRight, Plus } from "lucide-react";

import { IssueKey } from "@/components/domain/issue-key";
import { StatusBadge } from "@/components/domain/status-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { UserAvatar } from "@/components/domain/user-avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { IssueSummary } from "@/types";

import { SectionEmpty } from "@/components/issues/section-empty";

export interface SubtaskListProps {
  subtasks: IssueSummary[];
  isLoading?: boolean;
  onOpen: (issue: IssueSummary) => void;
  onAddSubtask: () => void;
  disabled?: boolean;
}

/** Subtasks of the current issue with progress. */
export function SubtaskList({
  subtasks,
  isLoading,
  onOpen,
  onAddSubtask,
  disabled,
}: SubtaskListProps) {
  const done = subtasks.filter((task) => task.status.category === "done").length;
  const hasSubtasks = subtasks.length > 0;
  const addSubtask = (
    <Button
      variant="ghost"
      size="sm"
      onClick={onAddSubtask}
      disabled={disabled}
      className="h-7 gap-1 text-xs"
    >
      <Plus />
      Add subtask
    </Button>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CornerDownRight className="size-4 text-muted-foreground" aria-hidden />
          <h3 className="text-sm font-semibold text-foreground">Subtasks</h3>
          {hasSubtasks ? (
            <span className="text-2xs text-muted-foreground">
              {done}/{subtasks.length} done
            </span>
          ) : null}
        </div>
        {hasSubtasks ? addSubtask : null}
      </div>

      {isLoading ? (
        <div className="space-y-1.5">
          {Array.from({ length: 2 }).map((_, index) => (
            <Skeleton key={index} className="h-8 w-full" />
          ))}
        </div>
      ) : !hasSubtasks ? (
        <SectionEmpty
          icon={CornerDownRight}
          message="Break this issue down into smaller pieces of work."
          action={addSubtask}
        />
      ) : (
        <ul className="divide-y divide-border/70 overflow-hidden rounded-md border border-border">
          {subtasks.map((task) => (
            <li key={task.id}>
              <button
                type="button"
                onClick={() => onOpen(task)}
                className={cn(
                  "flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-accent/60 focus-visible:bg-accent/60",
                )}
              >
                <TypeIcon type={task.type} withTooltip={false} />
                <IssueKey issueKey={task.key} muted />
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate text-sm",
                    task.status.category === "done" && "text-muted-foreground line-through",
                  )}
                >
                  {task.title}
                </span>
                <StatusBadge status={task.status} />
                <UserAvatar user={task.assignee} size="xs" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
