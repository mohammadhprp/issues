"use client";

import { BarChart3 } from "lucide-react";
import * as React from "react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { IssueSummary, Member } from "@/types";

import { formatPoints, storyPointsByAssignee } from "@/features/sprints/lib";

export interface StoryPointsByMemberProps {
  /** The sprint's issues (typically already in memory on the Backlog). */
  issues: IssueSummary[];
  members: Member[];
  /** Trigger label + accessible name. */
  label?: string;
  /** Render skeleton rows while the sprint issues refresh. */
  loading?: boolean;
  className?: string;
}

/**
 * Jira-style "story points by assignee" summary for a sprint. Renders an icon
 * trigger that opens a dense per-member popover (avatar + name + points + issue
 * count), an unassigned bucket, and a total footer. Aggregation is pure and
 * runs against the issues already held by the Backlog — no extra requests.
 */
function StoryPointsByMember({
  issues,
  members,
  label = "Story points by member",
  loading = false,
  className,
}: StoryPointsByMemberProps) {
  const [open, setOpen] = React.useState(false);

  const entries = React.useMemo(
    () => storyPointsByAssignee(issues, members),
    [issues, members],
  );
  const total = React.useMemo(
    () => entries.reduce((sum, entry) => sum + entry.points, 0),
    [entries],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              className={cn(
                "shrink-0 text-muted-foreground hover:text-foreground",
                className,
              )}
            >
              <BarChart3 />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>

      <PopoverContent align="end" className="w-72 p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <span className="text-xs font-semibold text-foreground">{label}</span>
          <span className="text-2xs tabular-nums text-muted-foreground">
            {formatPoints(total)} pt total
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto">
          {loading ? (
            <div className="space-y-1 p-2" aria-busy="true">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-7 w-full" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              No points assigned yet.
            </p>
          ) : (
            <ul className="py-1">
              {entries.map((entry) => (
                <li
                  key={entry.key}
                  className="flex h-8 items-center gap-2 px-3 text-xs"
                >
                  <UserAvatar
                    user={entry.user}
                    size="xs"
                    showTooltip={false}
                    fallbackLabel="Unassigned"
                  />
                  <span className="min-w-0 flex-1 truncate text-foreground">
                    {entry.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-2xs text-muted-foreground">
                    {entry.issueCount}{" "}
                    {entry.issueCount === 1 ? "issue" : "issues"}
                  </span>
                  <span className="w-12 shrink-0 text-right font-semibold tabular-nums text-foreground">
                    {formatPoints(entry.points)} pt
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!loading && entries.length > 0 ? (
          <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
            <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
              Total
            </span>
            <span className="text-xs font-semibold tabular-nums text-foreground">
              {formatPoints(total)} pt
            </span>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

export { StoryPointsByMember };
