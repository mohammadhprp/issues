"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  FolderKanban,
  Gauge,
  Rocket,
} from "lucide-react";
import Link from "next/link";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Section } from "@/components/common/section";
import {
  ChartCard,
  GroupedBarChart,
  ReportStatCard,
  ReportStatGridSkeleton,
} from "@/components/reports";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { IssueKey } from "@/components/domain/issue-key";

import { useReportRange, useWorkspaceReportOverview } from "../hooks";
import { csvFilename, formatPoints, rangeLabel, rangeQuery } from "../lib";
import { ReportToolbar } from "./report-toolbar";

/**
 * Workspace reports: a cross-project roll-up. Project-specific depth (sprints,
 * team, product) lives on each project's reports page.
 */
function WorkspaceReportsView() {
  const { workspace } = useWorkspace();
  const { range, setRange } = useReportRange();
  const overviewQuery = useWorkspaceReportOverview(workspace.id, range);

  const csv = {
    path: `/workspaces/${workspace.id}/reports/overview`,
    query: rangeQuery(range),
    filename: csvFilename(workspace.slug, "workspace-report"),
  };

  const toolbar = (
    <ReportToolbar range={range} onRangeChange={setRange} csv={csv} />
  );

  const chartSeries = [
    { key: "open", label: "Open", color: "var(--primary)" },
    { key: "completed", label: "Completed", color: "var(--success)" },
    { key: "overdue", label: "Overdue", color: "var(--destructive)" },
  ];

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 p-4 md:p-6">
      <PageHeader
        title="Workspace reports"
        description={`Cross-project delivery health for ${workspace.name}`}
      />

      {overviewQuery.isPending ? (
        <div className="space-y-4">
          {toolbar}
          <ReportStatGridSkeleton />
          <ChartCard title="Loading…" isLoading height={280} />
        </div>
      ) : overviewQuery.isError ? (
        <div className="space-y-4">
          {toolbar}
          <Section>
            <ErrorState
              error={overviewQuery.error}
              onRetry={() => void overviewQuery.refetch()}
            />
          </Section>
        </div>
      ) : (
        <div className="space-y-4">
          {toolbar}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <ReportStatCard
              label="Open issues"
              value={overviewQuery.data.open_issues}
              icon={CircleDot}
            />
            <ReportStatCard
              label="Completed"
              value={overviewQuery.data.completed_issues}
              icon={CheckCircle2}
              tone="success"
              hint={rangeLabel(range)}
            />
            <ReportStatCard
              label="Overdue"
              value={overviewQuery.data.overdue_issues}
              icon={AlertTriangle}
              tone={
                overviewQuery.data.overdue_issues > 0 ? "destructive" : "default"
              }
              hint="Across all projects"
            />
            <ReportStatCard
              label="Active sprints"
              value={overviewQuery.data.active_sprints}
              icon={Rocket}
            />
            <ReportStatCard
              label="Points completed"
              value={formatPoints(overviewQuery.data.story_points_completed)}
              icon={Gauge}
              tone="primary"
            />
            <ReportStatCard
              label="Projects"
              value={overviewQuery.data.projects.length}
              icon={FolderKanban}
            />
          </div>

          <ChartCard
            title="Project comparison"
            description="Open, completed and overdue issues per project"
            height={280}
          >
            <GroupedBarChart
              data={overviewQuery.data.projects.map((project) => ({
                label: project.key,
                open: project.open,
                completed: project.completed,
                overdue: project.overdue,
              }))}
              series={chartSeries}
              emptyTitle="No projects yet"
              ariaLabel="Open, completed and overdue issues per project"
            />
          </ChartCard>

          <Section title="Projects" description="Jump into a project report" flush>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <caption className="sr-only">
                  Open, completed and overdue issue counts per project.
                </caption>
                <thead>
                  <tr className="border-b border-border text-2xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 text-left font-medium">
                      Project
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      Open
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      Completed
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">
                      Overdue
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overviewQuery.data.projects.map((project) => (
                    <tr key={project.id} className="hover:bg-accent/30">
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/w/${workspace.slug}/projects/${project.key}/reports`}
                          className="flex items-center gap-2.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <IssueKey issueKey={project.key} muted />
                          <span className="truncate font-medium text-foreground hover:underline">
                            {project.name}
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                        {project.open}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-success">
                        {project.completed}
                      </td>
                      <td
                        className={
                          project.overdue > 0
                            ? "px-4 py-2.5 text-right tabular-nums text-destructive"
                            : "px-4 py-2.5 text-right tabular-nums text-muted-foreground"
                        }
                      >
                        {project.overdue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}
    </div>
  );
}

export { WorkspaceReportsView };
