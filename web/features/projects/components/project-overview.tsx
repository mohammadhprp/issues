"use client";

import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  Activity,
  CircleCheckBig,
  Flag,
  Layers,
  Rocket,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { useProject } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { ProgressBar } from "@/components/domain/progress-bar";
import { StatusBadge } from "@/components/domain/status-badge";
import { UserAvatar } from "@/components/domain/user-avatar";
import { ProjectGlyph } from "@/components/shell/workspace-sidebar";
import { StatCard, StatCardSkeleton } from "@/components/workspace/stat-card";
import { AvatarGroup } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { listIssues } from "@/lib/api/issues";
import { queryKeys } from "@/lib/query/keys";
import { formatDueDate, relativeTime } from "@/lib/utils/format";
import type { Member, Sprint } from "@/types";

import { useProjectMembers, useProjectOverview, useProjectSprints } from "../hooks";
import { ProjectHealthChart } from "./project-health";

function formatRange(start: string | null, end: string | null): string {
  const fmt = (value: string) => {
    const date = parseISO(value.slice(0, 10));
    return Number.isNaN(date.getTime()) ? value.slice(0, 10) : format(date, "d MMM");
  };
  if (!start && !end) return "No dates set";
  if (start && !end) return `From ${fmt(start)}`;
  if (!start && end) return `Until ${fmt(end)}`;
  return `${fmt(start as string)} – ${fmt(end as string)}`;
}

function percent(part: number, whole: number): number {
  if (!Number.isFinite(whole) || whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
}

function LeadChip({ role, member }: { role: string; member: Member | null }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-2xs uppercase tracking-wide text-muted-foreground">
        {role}
      </span>
      {member ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <UserAvatar user={member} size="sm" showTooltip={false} />
          <span className="truncate text-xs text-foreground">{member.name}</span>
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">Unassigned</span>
      )}
    </div>
  );
}

function ActiveSprintPanel({
  sprint,
  slug,
  projectKey,
}: {
  sprint: Sprint | null;
  slug: string;
  projectKey: string;
}) {
  if (!sprint) {
    return (
      <EmptyState
        icon={Rocket}
        size="sm"
        title="No active sprint"
        description="Start a sprint from the backlog to track progress here."
        action={
          <Button size="sm" variant="outline" asChild>
            <Link href={`/w/${slug}/projects/${projectKey}/sprints`}>Go to sprints</Link>
          </Button>
        }
      />
    );
  }
  const progress = percent(sprint.story_points_completed, sprint.story_points_committed);
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{sprint.name}</p>
          <p className="text-2xs text-muted-foreground">
            {formatRange(sprint.start_date, sprint.end_date)}
          </p>
        </div>
        <Badge variant="success">Active</Badge>
      </div>
      {sprint.goal ? (
        <p className="line-clamp-2 text-xs text-muted-foreground">{sprint.goal}</p>
      ) : null}
      <ProgressBar
        value={sprint.story_points_completed}
        max={Math.max(sprint.story_points_committed, 1)}
        showLabel
        label={`${progress}% of committed points complete`}
      />
      <div className="grid grid-cols-3 gap-2 text-center text-2xs text-muted-foreground">
        <div className="rounded-md bg-muted/60 px-2 py-1.5">
          <div className="text-sm text-foreground">
            {sprint.completed_count}/{sprint.issue_count}
          </div>
          Issues
        </div>
        <div className="rounded-md bg-muted/60 px-2 py-1.5">
          <div className="text-sm text-foreground">
            {sprint.story_points_completed}/{sprint.story_points_committed}
          </div>
          Points
        </div>
        <div className="rounded-md bg-muted/60 px-2 py-1.5">
          <div className="text-sm text-foreground">{progress}%</div>
          Done
        </div>
      </div>
      <Button variant="outline" size="sm" className="w-full" asChild>
        <Link href={`/w/${slug}/projects/${projectKey}/sprints/${sprint.id}`}>
          Open sprint
        </Link>
      </Button>
    </div>
  );
}

/** Project Overview (spec §7.4). */
export function ProjectOverview() {
  const { project } = useProject();
  const { workspace, members } = useWorkspace();

  const overviewQuery = useProjectOverview(project.id);
  const sprintsQuery = useProjectSprints(project.id);
  const projectMembersQuery = useProjectMembers(project.id);
  const issuesQuery = useQuery({
    queryKey: [...queryKeys.projects.issues(project.id), { limit: 8 }],
    queryFn: ({ signal }) => listIssues(project.id, { limit: 8, sort: "-updated_at" }, signal),
    staleTime: 30_000,
  });

  const memberById = React.useMemo(() => {
    const map = new Map<string, Member>();
    for (const member of members) map.set(member.user_id, member);
    return map;
  }, [members]);

  const sprints = sprintsQuery.data ?? [];
  const overview = overviewQuery.data;

  const activeSprint = overview?.active_sprint
    ? sprints.find((sprint) => sprint.id === overview.active_sprint?.id) ?? null
    : null;

  const upcomingSprint =
    [...sprints]
      .filter((sprint) => sprint.status === "planned")
      .sort((a, b) => (a.start_date ?? "").localeCompare(b.start_date ?? ""))[0] ?? null;

  const recentIssues = issuesQuery.data?.data ?? [];
  const projectMembers = projectMembersQuery.data ?? [];

  const lead = project.lead_id ? memberById.get(project.lead_id) ?? null : null;
  const po = project.product_owner_id ? memberById.get(project.product_owner_id) ?? null : null;
  const pm = project.project_manager_id
    ? memberById.get(project.project_manager_id) ?? null
    : null;

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 p-4 md:p-6">
      {/* Header */}
      <header className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
        <div className="flex items-start gap-3">
          <ProjectGlyph project={project} className="size-10 text-xs" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-semibold text-foreground">{project.name}</h1>
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
                {project.key}
              </span>
              <StatusBadge
                category={project.status === "active" ? "in_progress" : "backlog"}
                name={project.status}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              {project.description || "No description yet."}
            </p>
          </div>
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <span className="text-2xs text-muted-foreground">Members</span>
            {projectMembersQuery.isPending ? (
              <Skeleton className="h-7 w-20 rounded-full" />
            ) : projectMembers.length === 0 ? (
              <span className="text-xs text-muted-foreground">None</span>
            ) : (
              <AvatarGroup max={5}>
                {projectMembers.map((member) => (
                  <UserAvatar key={member.id} user={member} size="md" showTooltip={false} />
                ))}
              </AvatarGroup>
            )}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <LeadChip role="Lead" member={lead} />
          <LeadChip role="Product owner" member={po} />
          <LeadChip role="Manager" member={pm} />
        </div>
      </header>

      {/* Summary stats */}
      {overviewQuery.isPending ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <StatCardSkeleton key={index} />
          ))}
        </div>
      ) : overviewQuery.isError || !overview ? (
        <Section title="Summary">
          <ErrorState error={overviewQuery.error} onRetry={() => void overviewQuery.refetch()} compact />
        </Section>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Open issues" value={overview.open_issues} icon={Layers} />
          <StatCard
            label="Overdue"
            value={overview.overdue_issues}
            hint={overview.overdue_issues > 0 ? "needs attention" : undefined}
            icon={TriangleAlert}
          />
          <StatCard label="Completed" value={overview.completed_issues} icon={CircleCheckBig} />
          <StatCard
            label="Points completed"
            value={overview.story_points_completed}
            icon={Rocket}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          {/* Active sprint */}
          <Section title="Active sprint" flush>
            <div className="p-4">
              {sprintsQuery.isPending ? (
                <div className="space-y-3" aria-busy="true">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-1.5 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : (
                <ActiveSprintPanel
                  sprint={activeSprint}
                  slug={workspace.slug}
                  projectKey={project.key}
                />
              )}
            </div>
          </Section>

          {/* Recent issues */}
          <Section
            title="Recent issues"
            action={
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/w/${workspace.slug}/projects/${project.key}/issues`}>
                  View all
                </Link>
              </Button>
            }
            flush
          >
            {issuesQuery.isPending ? (
              <div className="space-y-2 p-4" aria-busy="true">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-3.5 w-full" />
                ))}
              </div>
            ) : issuesQuery.isError ? (
              <ErrorState error={issuesQuery.error} onRetry={() => void issuesQuery.refetch()} compact />
            ) : recentIssues.length === 0 ? (
              <EmptyState
                icon={Layers}
                size="sm"
                title="No issues yet"
                description="Create the first issue in this project."
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/w/${workspace.slug}/projects/${project.key}/issues`}>
                      Go to issues
                    </Link>
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-border">
                {recentIssues.map((issue) => (
                  <li key={issue.id}>
                    <Link
                      href={`/w/${workspace.slug}/projects/${project.key}/issues/${issue.key}`}
                      className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60"
                    >
                      <span className="w-16 shrink-0 font-mono text-2xs text-muted-foreground">
                        {issue.key}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                        {issue.title}
                      </span>
                      <StatusBadge status={issue.status} className="hidden sm:inline-flex" />
                      <UserAvatar user={issue.assignee} size="sm" showTooltip={false} />
                      <span className="hidden w-20 shrink-0 text-right text-2xs text-muted-foreground md:block">
                        {issue.due_date ? formatDueDate(issue.due_date) : relativeTime(issue.updated_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* Epics */}
          <Section
            title="Epics & milestones"
            action={
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/w/${workspace.slug}/projects/${project.key}/epics`}>All epics</Link>
              </Button>
            }
            flush
          >
            {overviewQuery.isPending ? (
              <div className="space-y-2 p-4" aria-busy="true">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-8 w-full" />
                ))}
              </div>
            ) : (overview?.epics.length ?? 0) === 0 ? (
              <EmptyState
                icon={Flag}
                size="sm"
                title="No epics yet"
                description="Epics group related work and roll up progress."
              />
            ) : (
              <ul className="divide-y divide-border">
                {overview?.epics.slice(0, 5).map((epic) => (
                  <li key={epic.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-16 shrink-0 font-mono text-2xs text-muted-foreground">
                      {epic.key}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {epic.title}
                    </span>
                    <ProgressBar
                      value={epic.progress}
                      max={1}
                      size="sm"
                      className="hidden w-32 sm:flex"
                      label={`${Math.round(epic.progress * 100)}% complete`}
                    />
                    <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                      {epic.closed}/{epic.closed + epic.open}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="flex flex-col gap-5">
          {/* Upcoming sprint */}
          <Section title="Upcoming sprint" flush>
            <div className="p-4">
              {sprintsQuery.isPending ? (
                <Skeleton className="h-12 w-full" />
              ) : upcomingSprint ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {upcomingSprint.name}
                    </span>
                    <Badge variant="muted">Planned</Badge>
                  </div>
                  <p className="text-2xs text-muted-foreground">
                    {formatRange(upcomingSprint.start_date, upcomingSprint.end_date)}
                  </p>
                  <div className="flex items-center gap-3 text-2xs text-muted-foreground">
                    <span>{upcomingSprint.issue_count} issues</span>
                    <span>{upcomingSprint.story_points_committed} pts</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No planned sprint. Create one from the sprints page.
                </p>
              )}
            </div>
          </Section>

          {/* Health chart */}
          <Section title="Project health" description="Issues by status" flush>
            <div className="p-4">
              {overviewQuery.isPending ? (
                <div className="space-y-2" aria-busy="true">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-2 w-full" />
                  ))}
                </div>
              ) : (
                <ProjectHealthChart byStatus={overview?.by_status ?? []} />
              )}
            </div>
          </Section>

          {/* Recent activity */}
          <Section title="Recent activity" description="Latest updates" flush>
            {issuesQuery.isPending ? (
              <div className="space-y-2 p-4" aria-busy="true">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-3.5 w-full" />
                ))}
              </div>
            ) : recentIssues.length === 0 ? (
              <EmptyState
                icon={Activity}
                size="sm"
                title="No activity yet"
                description="Updates to issues in this project appear here."
              />
            ) : (
              <ul className="divide-y divide-border">
                {recentIssues.slice(0, 6).map((issue) => (
                  <li key={issue.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-16 shrink-0 font-mono text-2xs text-muted-foreground">
                      {issue.key}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      updated
                    </span>
                    <span className="shrink-0 text-2xs text-muted-foreground">
                      {relativeTime(issue.updated_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
