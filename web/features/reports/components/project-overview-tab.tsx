"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Gauge,
  Rocket,
  Timer,
} from "lucide-react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import {
  ChartCard,
  DistributionChart,
  EpicProgressList,
  ReportStatCard,
  ReportStatCardSkeleton,
  ReportStatGridSkeleton,
} from "@/components/reports";
import type { ID } from "@/types";

import { useProjectReportOverview, useProjectSprints } from "../hooks";
import {
  completionPercent,
  csvFilename,
  formatDurationHours,
  formatPoints,
  rangeLabel,
  rangeQuery,
} from "../lib";
import type { ReportRange } from "../api";
import { ReportToolbar } from "./report-toolbar";

export interface ProjectOverviewTabProps {
  projectId: ID;
  projectKey: string;
  range: ReportRange;
  onRangeChange: (range: ReportRange) => void;
}

const CYCLE_TIME_HINT =
  "Average time from first transition into In Progress until first into Done. Issues that never started are excluded.";
const VELOCITY_HINT =
  "Story points completed in the selected range. Canceled issues are never counted as completed.";

/** Project roll-up: headline metrics, distributions and epic progress. */
function ProjectOverviewTab({
  projectId,
  projectKey,
  range,
  onRangeChange,
}: ProjectOverviewTabProps) {
  const overviewQuery = useProjectReportOverview(projectId, range);
  const sprintsQuery = useProjectSprints(projectId);

  const csv = {
    path: `/projects/${projectId}/reports/overview`,
    query: rangeQuery(range),
    filename: csvFilename(projectKey, "project-report"),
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
          {Array.from({ length: 4 }).map((_, index) => (
            <ChartCard key={index} title="Loading…" isLoading height={224} />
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
  const activeSprint =
    sprints.find((sprint) => sprint.status === "active") ??
    overview.active_sprint;
  const sprintPercent = activeSprint
    ? completionPercent(
        activeSprint.story_points_committed ?? 0,
        activeSprint.story_points_completed ?? 0,
      )
    : null;

  return (
    <div className="space-y-4">
      {toolbar}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <ReportStatCard label="Open issues" value={overview.open_issues} icon={CircleDot} />
        <ReportStatCard
          label="Completed"
          value={overview.completed_issues}
          icon={CheckCircle2}
          tone="success"
          hint={rangeLabel(range)}
        />
        <ReportStatCard
          label="Overdue"
          value={overview.overdue_issues}
          icon={AlertTriangle}
          tone={overview.overdue_issues > 0 ? "destructive" : "default"}
          hint="Past due date, not done"
        />
        <ReportStatCard
          label="Points completed"
          value={formatPoints(overview.story_points_completed)}
          icon={Gauge}
          tone="primary"
          tooltip={VELOCITY_HINT}
        />
        <ReportStatCard
          label="Avg cycle time"
          value={formatDurationHours(overview.avg_cycle_time_hours)}
          icon={Timer}
          tooltip={CYCLE_TIME_HINT}
          hint="In Progress → Done"
        />
        {sprintsQuery.isPending ? (
          <ReportStatCardSkeleton />
        ) : (
          <ReportStatCard
            label="Active sprint"
            value={sprintPercent === null ? "—" : `${sprintPercent}%`}
            icon={Rocket}
            hint={activeSprint?.name ?? "No active sprint"}
            tooltip="Completed points divided by committed points for the active sprint."
          />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Issues by status" description="Current workflow distribution" height={224}>
          <DistributionChart
            data={overview.by_status}
            variant="status"
            emptyTitle="No issues to break down"
            ariaLabel="Issues by status"
          />
        </ChartCard>
        <ChartCard title="Issues by priority" description="Urgent through low" height={224}>
          <DistributionChart
            data={overview.by_priority}
            variant="priority"
            emptyTitle="No issues to break down"
            ariaLabel="Issues by priority"
          />
        </ChartCard>
        <ChartCard title="Issues by type" description="Epic, story, task, bug" height={224}>
          <DistributionChart
            data={overview.by_type}
            variant="type"
            emptyTitle="No issues to break down"
            ariaLabel="Issues by type"
          />
        </ChartCard>
        <ChartCard title="Issues by assignee" description="Workload distribution" height={224}>
          <DistributionChart
            data={overview.by_assignee}
            variant="assignee"
            emptyTitle="No assigned issues"
            ariaLabel="Issues by assignee"
          />
        </ChartCard>
      </div>

      <Section
        title="Epic progress"
        description={`${overview.epics.length} epic(s)`}
      >
        <EpicProgressList epics={overview.epics} />
      </Section>
    </div>
  );
}

export { ProjectOverviewTab, CYCLE_TIME_HINT, VELOCITY_HINT };
