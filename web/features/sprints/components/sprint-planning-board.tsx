"use client";

import { Plus, Search, X } from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/empty-state";
import type { ID, IssueSummary, Sprint } from "@/types";

import {
  useAddIssuesToSprint,
  useCandidateIssues,
  useRemoveIssueFromSprint,
  useSprintIssues,
} from "../hooks";
import { formatPoints, sumStoryPoints } from "../lib";
import { SprintIssueRow } from "./sprint-issue-row";

function PlanningSkeleton() {
  return (
    <div className="space-y-2 p-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="h-3.5 w-14" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-3.5 w-10" />
        </div>
      ))}
    </div>
  );
}

export interface SprintPlanningBoardProps {
  projectId: ID;
  sprint: Sprint;
}

/**
 * Two-pane sprint planning board (spec §11, Workflow B): pick issues from the
 * project pool into the sprint. Point totals update live from the (optimistic)
 * sprint-issue cache.
 */
function SprintPlanningBoard({ projectId, sprint }: SprintPlanningBoardProps) {
  const sprintIssuesQuery = useSprintIssues(projectId, sprint.id);
  const candidatesQuery = useCandidateIssues(projectId);
  const addIssues = useAddIssuesToSprint(projectId, sprint.id);
  const removeIssue = useRemoveIssueFromSprint(projectId, sprint.id);
  const [query, setQuery] = React.useState("");

  const readOnly = sprint.status === "completed";
  const sprintIssues = React.useMemo(
    () => sprintIssuesQuery.data ?? [],
    [sprintIssuesQuery.data],
  );
  const inSprint = React.useMemo(
    () => new Set(sprintIssues.map((issue) => issue.id)),
    [sprintIssues],
  );
  const candidates = React.useMemo(
    () =>
      (candidatesQuery.data ?? []).filter((issue) => !inSprint.has(issue.id)),
    [candidatesQuery.data, inSprint],
  );
  const filteredCandidates = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return candidates;
    return candidates.filter(
      (issue) =>
        issue.title.toLowerCase().includes(needle) ||
        issue.key.toLowerCase().includes(needle),
    );
  }, [candidates, query]);

  const livePoints = sumStoryPoints(sprintIssues);
  const isLoading = sprintIssuesQuery.isPending || candidatesQuery.isPending;
  const isError = sprintIssuesQuery.isError || candidatesQuery.isError;
  const error = sprintIssuesQuery.error ?? candidatesQuery.error;

  function handleAdd(issue: IssueSummary) {
    addIssues.mutate([issue], {
      onError: (mutationError) => {
        toast.error("Could not add issue", {
          description:
            mutationError instanceof Error ? mutationError.message : undefined,
        });
      },
    });
  }

  function handleRemove(issue: IssueSummary) {
    removeIssue.mutate(issue.id, {
      onError: (mutationError) => {
        toast.error("Could not remove issue", {
          description:
            mutationError instanceof Error ? mutationError.message : undefined,
        });
      },
    });
  }

  return (
    <div className="space-y-3">
      {readOnly ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          This sprint is completed and read-only. Planning is disabled.
        </p>
      ) : null}

      {isError ? (
        <Section>
          <ErrorState
            error={error}
            compact
            onRetry={() => {
              void sprintIssuesQuery.refetch();
              void candidatesQuery.refetch();
            }}
          />
        </Section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Section
            title="Available issues"
            description={`${filteredCandidates.length} not in this sprint`}
            flush
            className="flex max-h-[36rem] flex-col"
            contentClassName="flex min-h-0 flex-1 flex-col"
            action={
              <div className="relative w-40">
                <Search
                  className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter…"
                  aria-label="Filter available issues"
                  className="h-8 pl-7 text-xs"
                />
              </div>
            }
          >
            <div className="min-h-0 flex-1 overflow-y-auto">
              {isLoading ? (
                <PlanningSkeleton />
              ) : filteredCandidates.length === 0 ? (
                <EmptyState
                  size="sm"
                  title={
                    candidates.length === 0
                      ? "Nothing left to plan"
                      : "No matching issues"
                  }
                  description={
                    candidates.length === 0
                      ? "Every project issue is already in this sprint."
                      : "Try a different search term."
                  }
                />
              ) : (
                filteredCandidates.map((issue) => (
                  <SprintIssueRow
                    key={issue.id}
                    issue={issue}
                    trailing={
                      <IconButton
                        variant="ghost"
                        size="icon-sm"
                        label={`Add ${issue.key} to ${sprint.name}`}
                        icon={<Plus />}
                        disabled={
                          readOnly ||
                          (addIssues.isPending &&
                            addIssues.variables?.[0]?.id === issue.id)
                        }
                        onClick={() => handleAdd(issue)}
                      />
                    }
                  />
                ))
              )}
            </div>
          </Section>

          <Section
            title={`In ${sprint.name}`}
            description={`${sprintIssues.length} issue(s) · ${formatPoints(
              livePoints,
            )} pts`}
            flush
            className="flex max-h-[36rem] flex-col"
            contentClassName="flex min-h-0 flex-1 flex-col"
            action={
              <span className="text-2xs tabular-nums text-muted-foreground">
                Committed {formatPoints(sprint.story_points_committed)} pts
              </span>
            }
          >
            <div className="min-h-0 flex-1 overflow-y-auto">
              {isLoading ? (
                <PlanningSkeleton />
              ) : sprintIssues.length === 0 ? (
                <EmptyState
                  size="sm"
                  title="No issues yet"
                  description="Add issues from the available list to start planning."
                />
              ) : (
                sprintIssues.map((issue) => (
                  <SprintIssueRow
                    key={issue.id}
                    issue={issue}
                    trailing={
                      <IconButton
                        variant="ghost"
                        size="icon-sm"
                        label={`Remove ${issue.key} from ${sprint.name}`}
                        icon={<X />}
                        disabled={
                          readOnly ||
                          (removeIssue.isPending &&
                            removeIssue.variables === issue.id)
                        }
                        onClick={() => handleRemove(issue)}
                      />
                    }
                  />
                ))
              )}
            </div>
          </Section>
        </div>
      )}
    </div>
  );
}

export { SprintPlanningBoard };
