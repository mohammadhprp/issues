"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { StatusBadge } from "@/components/domain/status-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { UserAvatar } from "@/components/domain/user-avatar";
import { cn } from "@/lib/utils";
import type { IssueSummary } from "@/types";

export interface HighPriorityBugsProps {
  issues: IssueSummary[];
  workspaceSlug: string;
  projectKey: string;
  isLoading?: boolean;
  className?: string;
}

/**
 * Unresolved urgent/high-priority bugs. Presented as a triage queue for the PO,
 * not a productivity metric (spec §12 PO report).
 */
function HighPriorityBugs({
  issues,
  workspaceSlug,
  projectKey,
  isLoading = false,
  className,
}: HighPriorityBugsProps) {
  if (isLoading) {
    return (
      <div className={cn("space-y-3", className)} aria-busy="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="size-4 rounded" />
            <Skeleton className="h-3.5 flex-1" />
            <Skeleton className="h-3.5 w-16" />
          </div>
        ))}
      </div>
    );
  }

  if (issues.length === 0) {
    return (
      <div className={cn("flex min-h-[160px] items-center justify-center", className)}>
        <EmptyState
          size="sm"
          icon={ShieldCheck}
          title="No high-priority bugs open"
          description="Urgent and high-priority bugs that are not done will appear here."
        />
      </div>
    );
  }

  return (
    <ul className={cn("divide-y divide-border", className)}>
      {issues.map((issue) => (
        <li key={issue.id}>
          <Link
            href={`/w/${workspaceSlug}/projects/${projectKey}/issues/${issue.key}`}
            className="flex items-center gap-3 py-2.5 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TypeIcon type={issue.type} />
            <IssueKey issueKey={issue.key} muted className="shrink-0" />
            <span
              className="min-w-0 flex-1 truncate text-sm text-foreground"
              title={issue.title}
            >
              {issue.title}
            </span>
            <PriorityBadge priority={issue.priority} hideLabel className="shrink-0" />
            <StatusBadge
              status={issue.status}
              className="hidden shrink-0 sm:inline-flex"
            />
            <UserAvatar user={issue.assignee} size="sm" className="shrink-0" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export { HighPriorityBugs };
