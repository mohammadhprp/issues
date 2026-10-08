import Link from "next/link";
import * as React from "react";

import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { StatusBadge } from "@/components/domain/status-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { UserAvatar } from "@/components/domain/user-avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { IssueSummary } from "@/types";

import { formatPoints } from "../lib";

export interface SprintIssueRowProps {
  issue: IssueSummary;
  /** When provided, the key/title link to the issue drawer route. */
  href?: string;
  /** Trailing controls (e.g. add/remove). */
  trailing?: React.ReactNode;
  /** Warning treatment for carry-over work. */
  highlight?: boolean;
  highlightLabel?: string;
  className?: string;
}

/** Dense, 36px issue row shared by the unfinished-work list and planning board. */
function SprintIssueRow({
  issue,
  href,
  trailing,
  highlight = false,
  highlightLabel = "Carry-over",
  className,
}: SprintIssueRowProps) {
  const titleClassName = "min-w-0 flex-1 truncate text-sm text-foreground";

  return (
    <div
      className={cn(
        "group flex min-h-9 items-center gap-3 border-b border-border/60 px-3 py-1.5 last:border-b-0",
        "transition-colors hover:bg-accent/40",
        highlight && "bg-warning/[0.06]",
        className,
      )}
    >
      <TypeIcon type={issue.type} />
      {href ? (
        <Link
          href={href}
          className="rounded-sm font-mono text-xs font-medium tabular-nums text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {issue.key}
        </Link>
      ) : (
        <IssueKey issueKey={issue.key} muted />
      )}
      {href ? (
        <Link
          href={href}
          className={cn(
            titleClassName,
            "rounded-sm transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          {issue.title}
        </Link>
      ) : (
        <span className={titleClassName}>{issue.title}</span>
      )}

      <div className="hidden shrink-0 items-center gap-3 md:flex">
        <StatusBadge status={issue.status} />
        <PriorityBadge variant="icon" priority={issue.priority} />
        <UserAvatar user={issue.assignee} size="xs" />
      </div>

      {highlight ? (
        <Badge variant="warning" className="shrink-0">
          {highlightLabel}
        </Badge>
      ) : null}

      {issue.story_points != null ? (
        <Badge variant="muted" className="shrink-0 tabular-nums">
          {formatPoints(issue.story_points)} pts
        </Badge>
      ) : null}

      {trailing ? (
        <div className="flex shrink-0 items-center gap-1">{trailing}</div>
      ) : null}
    </div>
  );
}

export { SprintIssueRow };
