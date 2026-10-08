"use client";

import { CheckCircle2, Play } from "lucide-react";
import Link from "next/link";

import { ProgressBar } from "@/components/domain/progress-bar";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Sprint } from "@/types";

import { completionPercent, formatPoints, formatSprintRange } from "../lib";
import { SprintStatusBadge } from "./sprint-status-badge";

export interface SprintCardProps {
  sprint: Sprint;
  workspaceSlug: string;
  projectKey: string;
  /** The project's currently active sprint, if any. */
  activeSprint: Sprint | null;
  onStart: (sprint: Sprint) => void;
  onComplete: (sprint: Sprint) => void;
}

/** One sprint summary row in the grouped sprint list. */
function SprintCard({
  sprint,
  workspaceSlug,
  projectKey,
  activeSprint,
  onStart,
  onComplete,
}: SprintCardProps) {
  const href = `/w/${workspaceSlug}/projects/${projectKey}/sprints/${sprint.id}`;
  const progress = completionPercent(
    sprint.story_points_committed,
    sprint.story_points_completed,
  );
  const blockedByActive =
    sprint.status === "planned" &&
    activeSprint !== null &&
    activeSprint.id !== sprint.id;

  return (
    <article className="flex flex-col gap-3 border-b border-border/70 px-4 py-3 last:border-b-0 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={href}
            className="truncate rounded-sm text-sm font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {sprint.name}
          </Link>
          <SprintStatusBadge status={sprint.status} />
          <span className="text-2xs text-muted-foreground">
            {formatSprintRange(sprint.start_date, sprint.end_date)}
          </span>
        </div>
        {sprint.goal ? (
          <p className="truncate text-xs text-muted-foreground">{sprint.goal}</p>
        ) : (
          <p className="text-xs text-muted-foreground/70">No goal set</p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs tabular-nums text-muted-foreground">
          <span>{sprint.issue_count} issues</span>
          <span>{sprint.completed_count} completed</span>
          <span>
            {formatPoints(sprint.story_points_completed)} /{" "}
            {formatPoints(sprint.story_points_committed)} pts
          </span>
        </div>
        <ProgressBar
          value={progress}
          tone={sprint.status === "completed" ? "success" : "primary"}
          label={`${sprint.name}: ${progress}% complete`}
          className="max-w-md"
        />
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {sprint.status === "planned" ? (
          blockedByActive ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} className="inline-flex rounded-md">
                  <Button size="sm" variant="outline" disabled>
                    <Play />
                    Start sprint
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                “{activeSprint?.name}” is already active. Only one sprint can be
                active at a time.
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button size="sm" variant="outline" onClick={() => onStart(sprint)}>
              <Play />
              Start sprint
            </Button>
          )
        ) : null}
        {sprint.status === "active" ? (
          <Button size="sm" variant="outline" onClick={() => onComplete(sprint)}>
            <CheckCircle2 />
            Complete sprint
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" asChild>
          <Link href={href}>View</Link>
        </Button>
      </div>
    </article>
  );
}

export { SprintCard };
