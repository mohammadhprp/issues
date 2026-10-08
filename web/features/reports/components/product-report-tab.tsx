"use client";

import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Flag,
  Inbox,
  Layers,
  TrendingUp,
} from "lucide-react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import {
  ChartCard,
  DistributionChart,
  EpicProgressList,
  ReportStatCard,
  ReportStatGridSkeleton,
  TrendChart,
} from "@/components/reports";
import type { ID, Sprint } from "@/types";

import {
  useEpicsReport,
  useHighPriorityBugs,
  useProjectReportOverview,
  useProjectSprints,
} from "../hooks";
import {
  csvFilename,
  finiteNumber,
  formatPoints,
  rangeQuery,
} from "../lib";
import type { ReportRange } from "../api";
import { HighPriorityBugs } from "./high-priority-bugs";
import { ReportToolbar } from "./report-toolbar";
import { SprintProgressPanel } from "./sprint-progress-panel";

export interface ProductReportTabProps {
  projectId: ID;
  projectKey: string;
  workspaceSlug: string;
  range: ReportRange;
  onRangeChange: (range: ReportRange) => void;
}

function sprintTime(sprint: Sprint): string {
  return sprint.start_date ?? sprint.created_at;
}

/** Product/PO view: backlog, priority mix, delivery trends and bug triage. */
function ProductReportTab({
  projectId,
  projectKey,
  workspaceSlug,
  range,
  onRangeChange,
}: ProductReportTabProps) {
  const overviewQuery = useProjectReportOverview(projectId, range);
  const sprintsQuery = useProjectSprints(projectId);
  const epicsQuery = useEpicsReport(projectId, range);
  const bugsQuery = useHighPriorityBugs(projectId);

  const csv = {
    path: `/projects/${projectId}/reports/epics`,
    query: rangeQuery(range),
    filename: csvFilename(projectKey, "epics-report"),
  };

  const toolbar = (
    <ReportToolbar range={range} onRangeChange={onRangeChange} csv={csv} />
  );

  if (overviewQuery.isPending) {
    return (
      <div className="space-y-4">
        {toolbar}
        <ReportStatGridSkeleton />
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <ChartCard key={index} title="Loading…" isLoading height={240} />
          ))}
        </div>
      </div>
    );
  }

  if (overviewQuery.isError) {
    return (
      <div className="space-y-4">
        {toolbar}
        <Section>
          <ErrorState
            error={overviewQuery.error}
            onRetry={() => void overviewQuery.refetch()}
          />
        </Section>
      </div>
    );
  }

  const overview = overviewQuery.data;
  const sprints = sprintsQuery.data ?? [];
  const activeSprint = sprints.find((sprint) => sprint.status === "active") ?? null;
  const completedSprints = sprints
    .filter((sprint) => sprint.status === "completed")
    .sort((a, b) => sprintTime(a).localeCompare(sprintTime(b)));

  const velocityData = completedSprints.map((sprint) => ({
    label: sprint.name,
    value: finiteNumber(sprint.story_points_completed),
  }));
  const deliveryData = completedSprints.map((sprint) => ({
    label: sprint.name,
    value: finiteNumber(sprint.completed_count),
  }));
  const avgVelocity =
    completedSprints.length > 0
      ? completedSprints.reduce(
          (sum, sprint) => sum + finiteNumber(sprint.story_points_completed),
          0,
        ) / completedSprints.length
      : null;

  const backlogBucket = overview.by_status.find((bucket) => bucket.key === "backlog");
  const backlogSize = backlogBucket?.count ?? 0;

  const epics = epicsQuery.data?.epics ?? overview.epics;
  const openBugs = bugsQuery.data?.length ?? 0;

  return (
    <div className="space-y-4">
      {toolbar}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <ReportStatCard
          label="Backlog size"
          value={backlogSize}
          icon={Inbox}
          hint="Issues in Backlog"
        />
        <ReportStatCard
          label="Planned points"
          value={
            activeSprint
              ? formatPoints(activeSprint.story_points_committed)
              : "—"
          }
          icon={Flag}
          hint={activeSprint?.name ?? "No active sprint"}
        />
        <ReportStatCard
          label="Completed points"
          value={
            activeSprint
              ? formatPoints(activeSprint.story_points_completed)
              : "—"
          }
          icon={CheckCircle2}
          tone="success"
          hint="Active sprint"
        />
        <ReportStatCard
          label="Avg velocity"
          value={avgVelocity === null ? "—" : formatPoints(avgVelocity)}
          icon={TrendingUp}
          tone="primary"
          hint={`${completedSprints.length} completed sprint(s)`}
          tooltip="Average story points completed per completed sprint. Canceled issues are excluded."
        />
        <ReportStatCard
          label="High-priority bugs"
          value={openBugs}
          icon={Bug}
          tone={openBugs > 0 ? "destructive" : "default"}
          hint="Unresolved urgent/high"
        />
        <ReportStatCard
          label="Overdue"
          value={overview.overdue_issues}
          icon={AlertTriangle}
          tone={overview.overdue_issues > 0 ? "destructive" : "default"}
          hint="Past due, not done"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="Epic progress"
          description={`${epics.length} epic(s)`}
        >
          <EpicProgressList epics={epics} isLoading={epicsQuery.isPending} />
        </Section>
        <ChartCard title="Priority distribution" description="Backlog priorities" height={260}>
          <DistributionChart
            data={overview.by_priority}
            variant="priority"
            emptyTitle="No issues to break down"
            ariaLabel="Issues by priority"
          />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Sprint velocity trend"
          description="Story points completed per sprint"
          height={220}
        >
          <TrendChart
            data={velocityData}
            variant="bar"
            color="var(--primary)"
            isLoading={sprintsQuery.isPending}
            emptyTitle="No completed sprints yet"
            emptyDescription="Velocity appears once a sprint is completed."
            valueSuffix="points"
            ariaLabel="Story points completed per completed sprint"
          />
        </ChartCard>
        <ChartCard
          title="Delivery trend"
          description="Issues completed per sprint"
          height={220}
        >
          <TrendChart
            data={deliveryData}
            variant="line"
            color="var(--success)"
            isLoading={sprintsQuery.isPending}
            emptyTitle="No completed sprints yet"
            emptyDescription="Delivery appears once a sprint is completed."
            valueSuffix="issues"
            ariaLabel="Issues completed per completed sprint"
          />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SprintProgressPanel
          sprint={activeSprint}
          isLoading={sprintsQuery.isPending}
          title="Planned vs completed"
          emptyDescription="Start a sprint to compare planned and completed work."
        />
        <Section
          title="High-priority unresolved bugs"
          description={`${openBugs} open`}
        >
          <HighPriorityBugs
            issues={bugsQuery.data ?? []}
            workspaceSlug={workspaceSlug}
            projectKey={projectKey}
            isLoading={bugsQuery.isPending}
          />
        </Section>
      </div>

      <p className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        <Layers className="size-3.5 shrink-0" aria-hidden />
        Epic progress reflects child issues that are Done; points are only shown
        when estimates exist.
      </p>
    </div>
  );
}

export { ProductReportTab };
