"use client";

import { Rocket } from "lucide-react";

import { Section } from "@/components/common/section";
import { ProgressBar } from "@/components/domain/progress-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { Sprint } from "@/types";

import { completionPercent, formatPoints } from "../lib";

export interface SprintProgressPanelProps {
  sprint: Sprint | null;
  isLoading?: boolean;
  title?: string;
  emptyDescription?: string;
  className?: string;
}

/**
 * Active-sprint health: committed vs completed story points and completion.
 * Sprint completion follows spec §58 (`completed / committed * 100`, zero-safe).
 */
function SprintProgressPanel({
  sprint,
  isLoading = false,
  title = "Active sprint",
  emptyDescription = "Start a sprint from the backlog to track its progress here.",
  className,
}: SprintProgressPanelProps) {
  if (isLoading) {
    return (
      <Section title={title} className={className}>
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-1.5 w-full" />
          <Skeleton className="h-3 w-28" />
        </div>
      </Section>
    );
  }

  if (!sprint) {
    return (
      <Section title={title} className={className}>
        <div className="flex min-h-[150px] items-center justify-center">
          <EmptyState
            size="sm"
            icon={Rocket}
            title="No active sprint"
            description={emptyDescription}
          />
        </div>
      </Section>
    );
  }

  const committed = sprint.story_points_committed ?? 0;
  const completed = sprint.story_points_completed ?? 0;
  const percent = completionPercent(committed, completed);

  return (
    <Section
      title={title}
      description={sprint.name}
      className={className}
    >
      <div className="space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <p className="text-2xl font-semibold tabular-nums text-foreground">
              {percent}%
            </p>
            <p className="text-2xs text-muted-foreground">
              {formatPoints(completed)} of {formatPoints(committed)} points
            </p>
          </div>
          <span className="text-right text-2xs text-muted-foreground">
            {formatDate(sprint.start_date)} – {formatDate(sprint.end_date)}
          </span>
        </div>
        <ProgressBar
          value={percent}
          tone={committed > 0 ? "primary" : "warning"}
          label={
            committed > 0
              ? `Active sprint ${percent} percent complete`
              : "No story points committed"
          }
        />
        {sprint.goal ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Goal:</span>{" "}
            {sprint.goal}
          </p>
        ) : null}
        {committed <= 0 ? (
          <p className={cn("text-2xs text-warning")}>
            No points committed yet — progress stays at 0% until issues are
            estimated and added.
          </p>
        ) : null}
      </div>
    </Section>
  );
}

export { SprintProgressPanel };
