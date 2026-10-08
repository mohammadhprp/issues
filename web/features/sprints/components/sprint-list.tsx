"use client";

import { CalendarRange, Plus } from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Section } from "@/components/common/section";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { ID, Sprint } from "@/types";

import { useSprints } from "../hooks";
import { groupSprints } from "../lib";
import { CompleteSprintDialog } from "./complete-sprint-dialog";
import { CreateSprintDialog } from "./create-sprint-dialog";
import { SprintCard } from "./sprint-card";
import { StartSprintDialog } from "./start-sprint-dialog";

export interface SprintListProps {
  projectId: ID;
  projectKey: string;
  workspaceSlug: string;
}

function SprintListSkeleton() {
  return (
    <div className="space-y-5">
      {Array.from({ length: 3 }).map((_, group) => (
        <Section key={group} title={<Skeleton className="h-3.5 w-28" />} flush>
          <div className="space-y-3 p-4">
            {Array.from({ length: 2 }).map((_, row) => (
              <div key={row} className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64" />
                <Skeleton className="h-1.5 w-full max-w-md" />
              </div>
            ))}
          </div>
        </Section>
      ))}
    </div>
  );
}

/**
 * Sprint list grouped by lifecycle state (active / planned / completed), with
 * create, start and complete actions. See spec §11.
 */
function SprintList({ projectId, projectKey, workspaceSlug }: SprintListProps) {
  const sprintsQuery = useSprints(projectId);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [startTarget, setStartTarget] = React.useState<Sprint | null>(null);
  const [completeTarget, setCompleteTarget] = React.useState<Sprint | null>(
    null,
  );

  const sprints = React.useMemo(
    () => sprintsQuery.data ?? [],
    [sprintsQuery.data],
  );
  const groups = React.useMemo(() => groupSprints(sprints), [sprints]);
  const activeSprint = groups.active[0] ?? null;

  const sections = [
    { key: "active", label: "Active", items: groups.active },
    { key: "planned", label: "Planned", items: groups.planned },
    { key: "completed", label: "Completed", items: groups.completed },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 p-4 md:p-6">
      <PageHeader
        title="Sprints"
        description="Plan, run and review time-boxed sprints."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus />
            New sprint
          </Button>
        }
      />

      {sprintsQuery.isPending ? (
        <SprintListSkeleton />
      ) : sprintsQuery.isError ? (
        <Section>
          <ErrorState
            error={sprintsQuery.error}
            onRetry={() => void sprintsQuery.refetch()}
          />
        </Section>
      ) : sprints.length === 0 ? (
        <Section>
          <EmptyState
            icon={CalendarRange}
            title="No sprints yet"
            description="Create your first sprint to start planning work in time-boxed iterations."
            action={
              <Button onClick={() => setCreateOpen(true)}>
                <Plus />
                New sprint
              </Button>
            }
          />
        </Section>
      ) : (
        <div className="space-y-5">
          {sections.map((section) => (
            <Section
              key={section.key}
              title={`${section.label} sprints`}
              description={String(section.items.length)}
              flush
            >
              {section.items.length === 0 ? (
                <EmptyState
                  size="sm"
                  title={`No ${section.label.toLowerCase()} sprints`}
                  description={
                    section.key === "active"
                      ? "Start a planned sprint to see it here."
                      : undefined
                  }
                />
              ) : (
                section.items.map((sprint) => (
                  <SprintCard
                    key={sprint.id}
                    sprint={sprint}
                    workspaceSlug={workspaceSlug}
                    projectKey={projectKey}
                    activeSprint={activeSprint}
                    onStart={setStartTarget}
                    onComplete={setCompleteTarget}
                  />
                ))
              )}
            </Section>
          ))}
        </div>
      )}

      {createOpen ? (
        <CreateSprintDialog
          open
          onOpenChange={setCreateOpen}
          projectId={projectId}
        />
      ) : null}
      {startTarget ? (
        <StartSprintDialog
          open={Boolean(startTarget)}
          onOpenChange={(open) => {
            if (!open) setStartTarget(null);
          }}
          projectId={projectId}
          sprint={startTarget}
          anotherActiveSprint={
            activeSprint && activeSprint.id !== startTarget.id
              ? activeSprint
              : null
          }
        />
      ) : null}

      {completeTarget ? (
        <CompleteSprintDialog
          open={Boolean(completeTarget)}
          onOpenChange={(open) => {
            if (!open) setCompleteTarget(null);
          }}
          projectId={projectId}
          sprint={completeTarget}
          sprints={sprints}
          unfinishedCount={Math.max(
            0,
            completeTarget.issue_count - completeTarget.completed_count,
          )}
        />
      ) : null}
    </div>
  );
}

export { SprintList };
