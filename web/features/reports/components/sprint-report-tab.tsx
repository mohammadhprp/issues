"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Flag,
  Gauge,
  Undo2,
} from "lucide-react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import {
  BurndownChart,
  ChartCard,
  DistributionChart,
  ReportStatCard,
  ReportStatGridSkeleton,
} from "@/components/reports";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Rocket as RocketIcon } from "lucide-react";
import type { ID, Sprint } from "@/types";

import { useProjectSprints, useSprintReport, useSprintSelection } from "../hooks";
import { completionPercent, csvFilename, formatPoints } from "../lib";
import { ReportToolbar } from "./report-toolbar";

export interface SprintReportTabProps {
  projectId: ID;
  projectKey: string;
}

function sprintStatusLabel(status: Sprint["status"]): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/** Sprint report: burndown, committed vs completed, scope change, distributions. */
function SprintReportTab({ projectId, projectKey }: SprintReportTabProps) {
  const sprintsQuery = useProjectSprints(projectId);
  const { sprintId, selectSprint } = useSprintSelection(sprintsQuery.data);
  const reportQuery = useSprintReport(projectId, sprintId);

  if (sprintsQuery.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-56" />
        <ReportStatGridSkeleton count={6} />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (sprintsQuery.isError) {
    return (
      <Section>
        <ErrorState
          error={sprintsQuery.error}
          onRetry={() => void sprintsQuery.refetch()}
        />
      </Section>
    );
  }

  const sprints = sprintsQuery.data ?? [];

  if (sprints.length === 0) {
    return (
      <Section>
        <EmptyState
          icon={RocketIcon}
          title="No sprints yet"
          description="Create a sprint in the backlog to generate a burndown and sprint report."
        />
      </Section>
    );
  }

  const selectedSprint = sprints.find((sprint) => sprint.id === sprintId) ?? null;

  const csv =
    sprintId && selectedSprint
      ? {
          path: `/projects/${projectId}/reports/sprints/${sprintId}`,
          filename: csvFilename(projectKey, selectedSprint.name, "sprint-report"),
        }
      : undefined;

  const toolbar = (
    <ReportToolbar csv={csv}>
      <Select
        value={sprintId ?? undefined}
        onValueChange={(value) => selectSprint(value)}
      >
        <SelectTrigger className="h-8 w-[220px]" aria-label="Select sprint">
          <SelectValue placeholder="Select sprint" />
        </SelectTrigger>
        <SelectContent>
          {sprints.map((sprint) => (
            <SelectItem key={sprint.id} value={sprint.id}>
              {sprint.name} · {sprintStatusLabel(sprint.status)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </ReportToolbar>
  );

  if (reportQuery.isPending) {
    return (
      <div className="space-y-4">
        {toolbar}
        <ReportStatGridSkeleton count={6} />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (reportQuery.isError) {
    return (
      <div className="space-y-4">
        {toolbar}
        <Section>
          <ErrorState
            error={reportQuery.error}
            onRetry={() => void reportQuery.refetch()}
          />
        </Section>
      </div>
    );
  }

  const report = reportQuery.data;
  const percent = completionPercent(report.committed_points, report.completed_points);

  return (
    <div className="space-y-4">
      {toolbar}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <ReportStatCard
          label="Committed"
          value={formatPoints(report.committed_points)}
          icon={Flag}
          hint="Points at start"
        />
        <ReportStatCard
          label="Completed"
          value={formatPoints(report.completed_points)}
          icon={CheckCircle2}
          tone="success"
        />
        <ReportStatCard
          label="Completion"
          value={`${percent}%`}
          icon={Gauge}
          tone="primary"
          tooltip="Completed points divided by committed points."
        />
        <ReportStatCard label="Issues done" value={report.issues_completed} />
        <ReportStatCard
          label="Carried over"
          value={report.issues_carried_over}
          icon={Undo2}
          tone={report.issues_carried_over > 0 ? "warning" : "default"}
          hint={`${formatPoints(report.carried_over)} pts`}
        />
        <ReportStatCard
          label="Scope added"
          value={report.scope_added}
          icon={ArrowUpRight}
          hint="After sprint start"
        />
        <ReportStatCard
          label="Scope removed"
          value={report.scope_removed}
          icon={ArrowDownRight}
          tone={report.scope_removed > 0 ? "destructive" : "default"}
          hint="Dropped / canceled"
        />
      </div>

      <ChartCard
        title="Burndown"
        description="Remaining story points vs the ideal line"
        height={300}
      >
        <BurndownChart points={report.burndown} />
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Status distribution" description="Issues in this sprint" height={220}>
          <DistributionChart
            data={report.by_status}
            variant="status"
            emptyTitle="No issues in this sprint"
            ariaLabel="Sprint issues by status"
          />
        </ChartCard>
        <ChartCard title="Assignee distribution" description="Issues in this sprint" height={220}>
          <DistributionChart
            data={report.by_assignee}
            variant="assignee"
            emptyTitle="No assigned issues"
            ariaLabel="Sprint issues by assignee"
          />
        </ChartCard>
      </div>
    </div>
  );
}

export { SprintReportTab };
