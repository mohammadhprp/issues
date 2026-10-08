"use client";

import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Pencil,
  Play,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { ProgressBar } from "@/components/domain/progress-bar";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ID, Sprint } from "@/types";

import { useUpdateSprint } from "../hooks";
import { completionPercent, formatSprintRange } from "../lib";
import { SprintStatusBadge } from "./sprint-status-badge";

export interface SprintHeaderProps {
  projectId: ID;
  projectKey: string;
  workspaceSlug: string;
  sprint: Sprint;
  anotherActiveSprint: Sprint | null;
  onStart: (sprint: Sprint) => void;
  onComplete: (sprint: Sprint) => void;
  onEdit: (sprint: Sprint) => void;
}

/** Sprint detail header: name, status, dates, editable goal, progress, actions. */
function SprintHeader({
  projectId,
  projectKey,
  workspaceSlug,
  sprint,
  anotherActiveSprint,
  onStart,
  onComplete,
  onEdit,
}: SprintHeaderProps) {
  const updateSprint = useUpdateSprint(projectId, sprint.id);
  const [editingGoal, setEditingGoal] = React.useState(false);
  const [goalDraft, setGoalDraft] = React.useState("");

  const readOnly = sprint.status === "completed";
  const progress = completionPercent(
    sprint.story_points_committed,
    sprint.story_points_completed,
  );
  const blockedByActive =
    sprint.status === "planned" &&
    anotherActiveSprint !== null &&
    anotherActiveSprint.id !== sprint.id;

  function saveGoal() {
    updateSprint.mutate(
      { goal: goalDraft.trim() },
      {
        onSuccess: () => {
          setEditingGoal(false);
          toast.success("Sprint goal updated");
        },
        onError: (error) => {
          toast.error("Could not update goal", {
            description: error instanceof Error ? error.message : undefined,
          });
        },
      },
    );
  }

  return (
    <div className="space-y-3">
      <Link
        href={`/w/${workspaceSlug}/projects/${projectKey}/sprints`}
        className="inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-3.5" />
        All sprints
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
              {sprint.name}
            </h1>
            <SprintStatusBadge status={sprint.status} />
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden />
              {formatSprintRange(sprint.start_date, sprint.end_date)}
            </span>
          </div>

          {editingGoal ? (
            <div className="max-w-2xl space-y-2">
              <Textarea
                value={goalDraft}
                onChange={(event) => setGoalDraft(event.target.value)}
                placeholder="What should this sprint achieve?"
                aria-label="Sprint goal"
                autoFocus
              />
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={saveGoal}
                  disabled={updateSprint.isPending}
                >
                  {updateSprint.isPending ? "Saving…" : "Save goal"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setGoalDraft(sprint.goal ?? "");
                    setEditingGoal(false);
                  }}
                  disabled={updateSprint.isPending}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <p className="min-w-0 text-sm text-muted-foreground">
                {sprint.goal || "No sprint goal set."}
              </p>
              {!readOnly ? (
                <IconButton
                  variant="ghost"
                  size="icon-sm"
                  label="Edit sprint goal"
                  icon={<Pencil />}
                  onClick={() => {
                    setGoalDraft(sprint.goal ?? "");
                    setEditingGoal(true);
                  }}
                />
              ) : null}
            </div>
          )}

          <div className="flex max-w-md items-center gap-3">
            <ProgressBar
              value={progress}
              tone={readOnly ? "success" : "primary"}
              label={`${sprint.name}: ${progress}% complete`}
              className="flex-1"
            />
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {progress}%
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!readOnly ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onEdit(sprint)}
            >
              <Pencil />
              Edit details
            </Button>
          ) : null}

          {sprint.status === "planned" ? (
            blockedByActive ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0} className="inline-flex rounded-md">
                    <Button size="sm" disabled>
                      <Play />
                      Start sprint
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  “{anotherActiveSprint?.name}” is already active. Only one
                  sprint can be active at a time.
                </TooltipContent>
              </Tooltip>
            ) : (
              <Button size="sm" onClick={() => onStart(sprint)}>
                <Play />
                Start sprint
              </Button>
            )
          ) : null}

          {sprint.status === "active" ? (
            <Button size="sm" onClick={() => onComplete(sprint)}>
              <CheckCircle2 />
              Complete sprint
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export { SprintHeader };
