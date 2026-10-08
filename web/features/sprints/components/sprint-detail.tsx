"use client";

import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ID } from "@/types";

import {
  useSprint,
  useSprintBurndown,
  useSprintIssues,
  useSprintReport,
  useSprints,
} from "../hooks";
import { isUnfinished } from "../lib";
import { BurndownChart } from "./burndown-chart";
import { CompleteSprintDialog } from "./complete-sprint-dialog";
import { EditSprintDialog } from "./edit-sprint-dialog";
import { IssuesByAssignee, IssuesByStatus } from "./sprint-breakdowns";
import { SprintHeader } from "./sprint-header";
import { SprintPlanningBoard } from "./sprint-planning-board";
import { SprintScopePanel, SprintStatCards } from "./sprint-stats";
import { StartSprintDialog } from "./start-sprint-dialog";
import { UnfinishedWork } from "./unfinished-work";

export interface SprintDetailProps {
  projectId: ID;
  projectKey: string;
  workspaceSlug: string;
  sprintId: ID;
}

function DetailSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 p-4 md:p-6">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-7 w-56" />
      <Skeleton className="h-4 w-72" />
      <Skeleton className="h-1.5 w-full max-w-md" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-20 w-full" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 w-full lg:col-span-2" />
        <Skeleton className="h-80 w-full" />
      </div>
    </div>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-20 w-full" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 w-full lg:col-span-2" />
        <Skeleton className="h-80 w-full" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    </div>
  );
}

/**
 * Sprint detail: header, report widgets (stats, scope, burndown, breakdowns),
 * unfinished/carry-over work, and the planning board (spec §11, §12).
 */
function SprintDetail({
  projectId,
  projectKey,
  workspaceSlug,
  sprintId,
}: SprintDetailProps) {
  const sprintQuery = useSprint(sprintId);
  const sprintsQuery = useSprints(projectId);
  const reportQuery = useSprintReport(projectId, sprintId);
  const burndownQuery = useSprintBurndown(sprintId);
  const issuesQuery = useSprintIssues(projectId, sprintId);

  const [tab, setTab] = React.useState("overview");
  const [startOpen, setStartOpen] = React.useState(false);
  const [completeOpen, setCompleteOpen] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);

  if (sprintQuery.isPending) {
    return <DetailSkeleton />;
  }

  if (sprintQuery.isError || !sprintQuery.data) {
    return (
      <div className="p-4 md:p-6">
        <Section>
          <ErrorState
            error={sprintQuery.error}
            onRetry={() => void sprintQuery.refetch()}
          />
        </Section>
      </div>
    );
  }

  const sprint = sprintQuery.data;
  const sprints = sprintsQuery.data ?? [];
  const activeSprint = sprints.find((item) => item.status === "active") ?? null;
  const anotherActiveSprint =
    activeSprint && activeSprint.id !== sprint.id ? activeSprint : null;
  const issues = issuesQuery.data ?? [];
  const unfinishedCount = issues.filter(isUnfinished).length;
  // Prefer the live member list (excludes soft-deleted rows the counter may
  // include); fall back to the sprint counter when the list is paginated.
  const total =
    issuesQuery.data && sprint.issue_count <= 200
      ? issuesQuery.data.length
      : sprint.issue_count;

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 p-4 md:p-6">
      <SprintHeader
        projectId={projectId}
        projectKey={projectKey}
        workspaceSlug={workspaceSlug}
        sprint={sprint}
        anotherActiveSprint={anotherActiveSprint}
        onStart={() => setStartOpen(true)}
        onComplete={() => setCompleteOpen(true)}
        onEdit={() => setEditOpen(true)}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="planning">Planning</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          {reportQuery.isPending ? (
            <ReportSkeleton />
          ) : reportQuery.isError ? (
            <Section>
              <ErrorState
                error={reportQuery.error}
                onRetry={() => void reportQuery.refetch()}
              />
            </Section>
          ) : reportQuery.data ? (
            <>
              <SprintStatCards
                total={total}
                completedIssues={reportQuery.data.issues_completed}
                committedPoints={reportQuery.data.committed_points}
                completedPoints={reportQuery.data.completed_points}
              />
              <div className="grid gap-4 lg:grid-cols-3">
                <Section
                  title="Burndown"
                  description="Remaining story points vs the ideal line"
                  className="lg:col-span-2"
                >
                  {burndownQuery.isError ? (
                    <ErrorState
                      error={burndownQuery.error}
                      compact
                      onRetry={() => void burndownQuery.refetch()}
                    />
                  ) : (
                    <BurndownChart
                      points={burndownQuery.data?.points ?? []}
                      isLoading={burndownQuery.isPending}
                    />
                  )}
                </Section>
                <SprintScopePanel report={reportQuery.data} />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <IssuesByStatus items={reportQuery.data.by_status} />
                <IssuesByAssignee items={reportQuery.data.by_assignee} />
              </div>
            </>
          ) : null}

          {issuesQuery.isError ? (
            <Section>
              <ErrorState
                error={issuesQuery.error}
                onRetry={() => void issuesQuery.refetch()}
              />
            </Section>
          ) : (
            <UnfinishedWork
              issues={issues}
              sprintStatus={sprint.status}
              workspaceSlug={workspaceSlug}
              projectKey={projectKey}
              isLoading={issuesQuery.isPending}
              carriedOverCount={reportQuery.data?.issues_carried_over ?? 0}
            />
          )}
        </TabsContent>

        <TabsContent value="planning">
          <SprintPlanningBoard projectId={projectId} sprint={sprint} />
        </TabsContent>
      </Tabs>

      {startOpen ? (
        <StartSprintDialog
          open
          onOpenChange={setStartOpen}
          projectId={projectId}
          sprint={sprint}
          anotherActiveSprint={anotherActiveSprint}
        />
      ) : null}
      {completeOpen ? (
        <CompleteSprintDialog
          open
          onOpenChange={setCompleteOpen}
          projectId={projectId}
          sprint={sprint}
          sprints={sprints}
          unfinishedCount={unfinishedCount}
          onCompleted={() => setTab("overview")}
        />
      ) : null}
      {editOpen ? (
        <EditSprintDialog
          open
          onOpenChange={setEditOpen}
          projectId={projectId}
          sprint={sprint}
        />
      ) : null}
    </div>
  );
}

export { SprintDetail };
