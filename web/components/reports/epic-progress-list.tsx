import { Layers } from "lucide-react";

import { ProgressBar } from "@/components/domain/progress-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { ReportEpic } from "@/features/reports/api";
import { finiteNumber, formatPoints, fractionPercent } from "@/features/reports/lib";
import { cn } from "@/lib/utils";

export interface EpicProgressListProps {
  epics: ReportEpic[];
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

function EpicProgressRow({ epic }: { epic: ReportEpic }) {
  const percent = fractionPercent(epic.progress);
  const hasPoints =
    typeof epic.story_points === "number" && epic.story_points > 0;

  return (
    <li className="flex flex-col gap-1.5 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-2xs font-medium text-muted-foreground">
            {epic.key}
          </span>
          <span className="truncate text-sm text-foreground" title={epic.title}>
            {epic.title}
          </span>
        </span>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
          {percent}%
        </span>
      </div>
      <ProgressBar
        value={percent}
        tone={percent >= 100 ? "success" : "primary"}
        size="sm"
        label={`${epic.title}: ${percent} percent complete`}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-2xs text-muted-foreground">
        <span>
          <span className="font-medium tabular-nums text-foreground">
            {epic.closed}
          </span>{" "}
          closed
        </span>
        <span>
          <span className="font-medium tabular-nums text-foreground">
            {epic.open}
          </span>{" "}
          open
        </span>
        {hasPoints ? (
          <span>
            <span className="font-medium tabular-nums text-foreground">
              {formatPoints(finiteNumber(epic.story_points_completed))}
            </span>
            {" / "}
            {formatPoints(finiteNumber(epic.story_points))} pts
          </span>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Epic roll-up: progress bars with open/closed counts and (when available)
 * completed vs total story points. Degrades to an empty state when a project
 * has no epics (spec §12).
 */
function EpicProgressList({
  epics,
  isLoading = false,
  emptyTitle = "No epics yet",
  emptyDescription = "Create an epic to track delivery progress across its child issues.",
  className,
}: EpicProgressListProps) {
  if (isLoading) {
    return (
      <div className={cn("space-y-4", className)} aria-busy="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-1.5 w-full" />
          </div>
        ))}
      </div>
    );
  }

  if (epics.length === 0) {
    return (
      <div className={cn("flex min-h-[180px] items-center justify-center", className)}>
        <EmptyState
          size="sm"
          icon={Layers}
          title={emptyTitle}
          description={emptyDescription}
        />
      </div>
    );
  }

  return (
    <ul className={cn("divide-y divide-border", className)}>
      {epics.map((epic) => (
        <EpicProgressRow key={epic.id} epic={epic} />
      ))}
    </ul>
  );
}

export { EpicProgressList };
