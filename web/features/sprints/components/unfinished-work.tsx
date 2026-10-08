"use client";

import { CheckCircle2, Undo2 } from "lucide-react";

import { Section } from "@/components/common/section";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { IssueSummary, SprintStatus } from "@/types";

import { isUnfinished } from "../lib";
import { SprintIssueRow } from "./sprint-issue-row";

export interface UnfinishedWorkProps {
  issues: IssueSummary[];
  sprintStatus: SprintStatus;
  workspaceSlug: string;
  projectKey: string;
  isLoading?: boolean;
  /** Report's carried-over issue count (may exceed the listed rows). */
  carriedOverCount?: number;
}

/**
 * Unfinished work for a sprint. For a completed sprint these are the carry-over
 * issues (assigned but not terminal when the sprint closed, spec §58).
 */
function UnfinishedWork({
  issues,
  sprintStatus,
  workspaceSlug,
  projectKey,
  isLoading = false,
  carriedOverCount = 0,
}: UnfinishedWorkProps) {
  const unfinished = issues.filter(isUnfinished);
  const isCarryOver = sprintStatus === "completed";
  const hiddenCarryOver =
    isCarryOver && unfinished.length === 0 && carriedOverCount > 0;

  return (
    <Section
      title="Unfinished work"
      description={
        isLoading
          ? undefined
          : `${unfinished.length} of ${issues.length} issue(s)`
      }
      flush
    >
      {isLoading ? (
        <div className="space-y-2 p-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="size-4 rounded" />
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="h-3.5 flex-1" />
            </div>
          ))}
        </div>
      ) : unfinished.length === 0 ? (
        hiddenCarryOver ? (
          <EmptyState
            size="sm"
            icon={Undo2}
            title={`${carriedOverCount} issue(s) carried over`}
            description="These issues left the sprint when it completed and now live in the backlog or a later sprint."
          />
        ) : (
          <EmptyState
            size="sm"
            icon={CheckCircle2}
            title="No unfinished work"
            description="Every issue in this sprint is done or canceled."
          />
        )
      ) : (
        unfinished.map((issue) => (
          <SprintIssueRow
            key={issue.id}
            issue={issue}
            href={`/w/${workspaceSlug}/projects/${projectKey}/issues/${issue.key}`}
            highlight={isCarryOver}
            highlightLabel="Carry-over"
          />
        ))
      )}
    </Section>
  );
}

export { UnfinishedWork };
