"use client";

import * as React from "react";

import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { UserAvatar } from "@/components/domain/user-avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getStatusMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";
import type { IssueSummary, ProjectStatus } from "@/types";

import { labelColor } from "@/components/issues/labels";

export interface IssueBoardProps {
  issues: IssueSummary[];
  statuses: ProjectStatus[];
  isLoading?: boolean;
  onOpen: (issue: IssueSummary) => void;
}

/** Compact, read-only board view of the filtered issue list. */
export function IssueBoard({ issues, statuses, isLoading, onOpen }: IssueBoardProps) {
  const grouped = React.useMemo(() => {
    const map = new Map<string, IssueSummary[]>();
    for (const status of statuses) map.set(status.id, []);
    for (const issue of issues) {
      const bucket = map.get(issue.status.id);
      if (bucket) bucket.push(issue);
      else map.set(issue.status.id, [issue]);
    }
    return map;
  }, [issues, statuses]);

  const ordered = React.useMemo(
    () => [...statuses].sort((a, b) => a.position - b.position),
    [statuses],
  );

  if (isLoading) {
    return (
      <div className="flex gap-3 overflow-x-auto p-4">
        {ordered.map((status) => (
          <div key={status.id} className="w-72 shrink-0 space-y-2">
            <Skeleton className="h-6 w-full" />
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-full" />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (issues.length === 0) {
    return (
      <EmptyState
        title="No issues match these filters."
        description="Adjust or clear filters to see more work."
        className="h-[60dvh]"
      />
    );
  }

  return (
    <div className="flex h-[calc(100dvh-12.5rem)] gap-3 overflow-x-auto p-4">
      {ordered.map((status) => {
        const items = grouped.get(status.id) ?? [];
        const meta = getStatusMeta(status.category);
        const Icon = meta.icon;
        return (
          <section
            key={status.id}
            className="flex w-72 shrink-0 flex-col rounded-lg border border-border bg-muted/20"
            aria-label={`${status.name} column`}
          >
            <header className="flex items-center gap-2 border-b border-border px-3 py-2">
              <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />
              <h3 className="text-xs font-semibold text-foreground">{status.name}</h3>
              <span className="text-2xs text-muted-foreground">{items.length}</span>
            </header>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
              {items.length === 0 ? (
                <p className="px-2 py-6 text-center text-2xs text-muted-foreground">
                  No issues
                </p>
              ) : (
                items.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => onOpen(issue)}
                    className={cn(
                      "w-full rounded-md border border-border bg-card p-2 text-left transition-colors",
                      "hover:border-muted-foreground/40 hover:bg-accent/40 focus-visible:bg-accent/40",
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <TypeIcon type={issue.type} withTooltip={false} />
                      <IssueKey issueKey={issue.key} muted />
                      <span className="ml-auto">
                        <PriorityBadge priority={issue.priority} variant="icon" />
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-foreground">{issue.title}</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <UserAvatar user={issue.assignee} size="xs" />
                      {issue.story_points != null ? (
                        <span className="font-mono text-2xs text-muted-foreground">
                          {issue.story_points}
                        </span>
                      ) : null}
                      <span className="ml-auto flex items-center gap-1">
                        {issue.labels.slice(0, 3).map((label) => (
                          <span
                            key={label.id}
                            className="size-2 rounded-full"
                            style={{ backgroundColor: labelColor(label.color) }}
                            title={label.name}
                          />
                        ))}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
