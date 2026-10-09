"use client";

import Link from "next/link";

import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { StatusBadge } from "@/components/domain/status-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { UserAvatar } from "@/components/domain/user-avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDueDate, isOverdue } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import type { WorkspaceIssue } from "../types";

export interface IssueRowProps {
  issue: WorkspaceIssue;
  href: string;
  /** Show the owning project chip (cross-project lists). */
  showProject?: boolean;
  className?: string;
}

/** Dense, keyboard-accessible issue row used by workspace-level lists. */
function IssueRow({ issue, href, showProject = true, className }: IssueRowProps) {
  const overdue = isOverdue(issue.due_date);
  return (
    <Link
      href={href}
      className={cn(
        "group flex h-10 items-center gap-2.5 px-4 transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none",
        className,
      )}
    >
      <TypeIcon type={issue.type} withTooltip={false} />
      <IssueKey issueKey={issue.key} muted className="w-16 shrink-0" />
      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
        {issue.title}
      </span>
      {showProject ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="hidden shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground sm:inline-block">
              {issue.projectKey}
            </span>
          </TooltipTrigger>
          <TooltipContent>{issue.projectName}</TooltipContent>
        </Tooltip>
      ) : null}
      <StatusBadge status={issue.status} className="hidden w-28 shrink-0 md:inline-flex" />
      <PriorityBadge priority={issue.priority} variant="icon" />
      <UserAvatar user={issue.assignee} size="sm" />
      <span
        className={cn(
          "hidden w-20 shrink-0 text-right text-2xs tabular-nums sm:block",
          overdue ? "font-medium text-destructive" : "text-muted-foreground",
        )}
      >
        {issue.due_date ? formatDueDate(issue.due_date) : "—"}
      </span>
    </Link>
  );
}

export { IssueRow };
