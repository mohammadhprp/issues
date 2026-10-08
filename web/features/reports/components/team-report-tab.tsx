"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  ListChecks,
  Timer,
  Users,
} from "lucide-react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import {
  ChartCard,
  GroupedBarChart,
  ReportStatCard,
  ReportStatGridSkeleton,
} from "@/components/reports";
import { UserAvatar } from "@/components/domain/user-avatar";
import type { ID } from "@/types";

import { useTeamReport } from "../hooks";
import {
  csvFilename,
  finiteNumber,
  formatDurationHours,
  formatPoints,
  rangeQuery,
} from "../lib";
import type { ReportRange, TeamMemberReport } from "../api";
import { ReportToolbar } from "./report-toolbar";

export interface TeamReportTabProps {
  projectId: ID;
  projectKey: string;
  range: ReportRange;
  onRangeChange: (range: ReportRange) => void;
}

function firstName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

function averageCycleTime(members: TeamMemberReport[]): number | null {
  const values = members
    .map((member) => member.avg_cycle_time_hours)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Team planning view: where work sits per member, not a performance score. */
function TeamReportTab({
  projectId,
  projectKey,
  range,
  onRangeChange,
}: TeamReportTabProps) {
  const teamQuery = useTeamReport(projectId, range);

  const csv = {
    path: `/projects/${projectId}/reports/team`,
    query: rangeQuery(range),
    filename: csvFilename(projectKey, "team-report"),
  };

  const toolbar = (
    <ReportToolbar range={range} onRangeChange={onRangeChange} csv={csv} />
  );

  if (teamQuery.isPending) {
    return (
      <div className="space-y-4">
        {toolbar}
        <ReportStatGridSkeleton />
        <ChartCard title="Loading…" isLoading height={260} />
      </div>
    );
  }

  if (teamQuery.isError) {
    return (
      <div className="space-y-4">
        {toolbar}
        <Section>
          <ErrorState
            error={teamQuery.error}
            onRetry={() => void teamQuery.refetch()}
          />
        </Section>
      </div>
    );
  }

  const members = [...teamQuery.data.members].sort(
    (a, b) => b.assigned - a.assigned,
  );

  const totals = members.reduce(
    (acc, member) => ({
      assigned: acc.assigned + member.assigned,
      completed: acc.completed + member.completed,
      open: acc.open + member.open,
      overdue: acc.overdue + member.overdue,
      points: acc.points + finiteNumber(member.story_points_completed),
    }),
    { assigned: 0, completed: 0, open: 0, overdue: 0, points: 0 },
  );

  const avgCycle = averageCycleTime(members);

  const chartData = members.map((member) => ({
    label: firstName(member.name),
    assigned: member.assigned,
    completed: member.completed,
  }));

  const chartSeries = [
    { key: "assigned", label: "Assigned", color: "var(--primary)" },
    { key: "completed", label: "Completed", color: "var(--success)" },
  ];

  return (
    <div className="space-y-4">
      {toolbar}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <ReportStatCard label="Members" value={members.length} icon={Users} />
        <ReportStatCard label="Assigned" value={totals.assigned} icon={ListChecks} />
        <ReportStatCard
          label="Completed"
          value={totals.completed}
          icon={CheckCircle2}
          tone="success"
        />
        <ReportStatCard
          label="Open"
          value={totals.open}
          icon={Gauge}
        />
        <ReportStatCard
          label="Overdue"
          value={totals.overdue}
          icon={AlertTriangle}
          tone={totals.overdue > 0 ? "destructive" : "default"}
        />
        <ReportStatCard
          label="Avg cycle time"
          value={formatDurationHours(avgCycle)}
          icon={Timer}
          hint={`${formatPoints(totals.points)} pts completed`}
          tooltip="Average of each member's In Progress → Done cycle time for the range."
        />
      </div>

      <ChartCard
        title="Workload vs completion"
        description="Issues assigned compared with issues completed"
        height={260}
      >
        <GroupedBarChart
          data={chartData}
          series={chartSeries}
          emptyTitle="No members to show"
          ariaLabel="Assigned versus completed issues per member"
        />
      </ChartCard>

      <Section
        title="Per-member breakdown"
        description="Planning and visibility only"
        flush
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">
              Issues assigned, completed, open and overdue per team member,
              including story points completed and average cycle time.
            </caption>
            <thead>
              <tr className="border-b border-border text-2xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  Member
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Assigned
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Completed
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Open
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Overdue
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Points done
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  Avg cycle
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {members.map((member) => (
                <tr key={member.user_id} className="hover:bg-accent/30">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        user={{
                          id: member.user_id,
                          name: member.name,
                          avatar_url: member.avatar_url,
                        }}
                        size="sm"
                        showTooltip={false}
                      />
                      <span className="truncate font-medium text-foreground">
                        {member.name}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                    {member.assigned}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-success">
                    {member.completed}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                    {member.open}
                  </td>
                  <td
                    className={
                      member.overdue > 0
                        ? "px-3 py-2.5 text-right tabular-nums text-destructive"
                        : "px-3 py-2.5 text-right tabular-nums text-muted-foreground"
                    }
                  >
                    {member.overdue}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                    {formatPoints(member.story_points_completed)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                    {formatDurationHours(member.avg_cycle_time_hours)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <p className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        These figures describe where work currently sits and how it is moving.
        They are a planning and visibility aid — not a developer performance
        score. Cycle time and carry-over reflect process and dependencies as
        much as individual effort, so read them alongside context, never in
        isolation.
      </p>
    </div>
  );
}

export { TeamReportTab };
