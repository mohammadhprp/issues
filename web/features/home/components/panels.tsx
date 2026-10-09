"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Bell,
  CalendarClock,
  CircleUserRound,
  FolderKanban,
  Inbox,
  Plus,
  Rocket,
} from "lucide-react";
import Link from "next/link";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { useCommandMenu } from "@/components/providers/command-menu-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { ProgressBar } from "@/components/domain/progress-bar";
import { UserAvatar } from "@/components/domain/user-avatar";
import { ProjectGlyph } from "@/components/shell/workspace-sidebar";
import { StatCard, StatCardSkeleton } from "@/components/workspace/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { listNotifications } from "@/lib/api/notifications";
import { formatDueDate, isOverdue, relativeTime } from "@/lib/utils/format";
import { queryKeys } from "@/lib/query/keys";
import { cn } from "@/lib/utils";
import type { Sprint } from "@/types";
import { IssueRow, useWorkspaceIssues, type WorkspaceIssue } from "@/features/work";

import { useActiveSprints, useWorkspaceReport } from "../hooks";

const PANEL_LIMIT = 6;

function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4" aria-busy="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="h-3.5 w-14" />
          <Skeleton className="h-3.5 flex-1" />
        </div>
      ))}
    </div>
  );
}

function IssueRows({
  issues,
  slug,
  empty,
}: {
  issues: WorkspaceIssue[];
  slug: string;
  empty: React.ReactNode;
}) {
  if (issues.length === 0) return <>{empty}</>;
  return (
    <ul className="divide-y divide-border">
      {issues.map((issue) => (
        <li key={issue.id}>
          <IssueRow
            issue={issue}
            href={`/w/${slug}/projects/${issue.projectKey}/issues/${issue.key}`}
          />
        </li>
      ))}
    </ul>
  );
}

/** Four headline workspace metrics (spec §7.2). */
export function HomeStats() {
  const { workspace } = useWorkspace();
  const query = useWorkspaceReport(workspace.id);

  if (query.isPending) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <StatCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <Section
        title="Workspace pulse"
        action={
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
            Retry
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          Reporting isn&apos;t available right now.
        </p>
      </Section>
    );
  }

  const report = query.data;
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard label="Open issues" value={report.open_issues} icon={FolderKanban} />
      <StatCard
        label="Overdue"
        value={report.overdue_issues}
        hint={report.overdue_issues > 0 ? "needs attention" : undefined}
        icon={CalendarClock}
      />
      <StatCard label="Completed" value={report.completed_issues} icon={Activity} />
      <StatCard
        label="Points completed"
        value={report.story_points_completed}
        hint={`${report.active_sprints} active sprint${report.active_sprints === 1 ? "" : "s"}`}
        icon={Rocket}
      />
    </div>
  );
}

/** My open issues across every project. */
export function MyOpenIssuesPanel() {
  const { workspace, projects } = useWorkspace();
  const { issues, isLoading, isError, error, refetch } = useWorkspaceIssues(
    projects,
    "assigned",
    {},
    { limit: 50, openOnly: true },
  );
  const visible = issues.slice(0, PANEL_LIMIT);

  return (
    <Section
      title="My open issues"
      action={
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/w/${workspace.slug}/my-work`}>My Work</Link>
        </Button>
      }
      flush
    >
      {isError ? (
        <ErrorState error={error} onRetry={refetch} compact />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : (
        <IssueRows
          issues={visible}
          slug={workspace.slug}
          empty={
            <EmptyState
              icon={CircleUserRound}
              size="sm"
              title="Nothing assigned to you"
              description="Issues assigned to you across every project will show up here."
            />
          }
        />
      )}
    </Section>
  );
}

/** Issues due in the next seven days. */
export function DueSoonPanel() {
  const { workspace, projects } = useWorkspace();
  const { issues, isLoading, isError, error, refetch } = useWorkspaceIssues(
    projects,
    "recent",
    { due: "this_week" },
    { limit: 50, openOnly: true },
  );
  const visible = [...issues]
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""))
    .slice(0, PANEL_LIMIT);

  return (
    <Section title="Due soon" description="Next 7 days" flush>
      {isError ? (
        <ErrorState error={error} onRetry={refetch} compact />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          size="sm"
          title="No upcoming deadlines"
          description="Open issues due in the next seven days will be listed here."
        />
      ) : (
        <ul className="divide-y divide-border">
          {visible.map((issue) => (
            <li key={issue.id}>
              <Link
                href={`/w/${workspace.slug}/projects/${issue.projectKey}/issues/${issue.key}`}
                className="flex h-10 items-center gap-3 px-4 transition-colors hover:bg-accent/60"
              >
                <span className="w-16 shrink-0 font-mono text-2xs text-muted-foreground">
                  {issue.key}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                  {issue.title}
                </span>
                <span
                  className={cn(
                    "shrink-0 text-2xs tabular-nums",
                    isOverdue(issue.due_date)
                      ? "font-medium text-destructive"
                      : "text-muted-foreground",
                  )}
                >
                  {formatDueDate(issue.due_date)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function ActiveSprintCard({
  sprint,
  projectName,
  projectKey,
  slug,
}: {
  sprint: Sprint;
  projectName: string;
  projectKey: string;
  slug: string;
}) {
  const total = Math.max(sprint.issue_count, 1);
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{sprint.name}</p>
          <p className="truncate text-2xs text-muted-foreground">{projectName}</p>
        </div>
        <Badge variant="success">Active</Badge>
      </div>
      {sprint.goal ? (
        <p className="line-clamp-2 text-xs text-muted-foreground">{sprint.goal}</p>
      ) : null}
      <ProgressBar
        value={sprint.completed_count}
        max={total}
        showLabel
        label={`${sprint.completed_count} of ${sprint.issue_count} issues complete`}
      />
      <div className="grid grid-cols-2 gap-2 text-2xs text-muted-foreground">
        <div className="rounded-md bg-muted/60 px-2.5 py-1.5">
          <span className="text-foreground">
            {sprint.completed_count}/{sprint.issue_count}
          </span>{" "}
          issues
        </div>
        <div className="rounded-md bg-muted/60 px-2.5 py-1.5">
          <span className="text-foreground">
            {sprint.story_points_completed}/{sprint.story_points_committed}
          </span>{" "}
          pts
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

/** Active sprint summary across the workspace. */
export function ActiveSprintPanel() {
  const { workspace, projects } = useWorkspace();
  const { data, isLoading, isError, refetch } = useActiveSprints(projects);

  return (
    <Section
      title="Active sprints"
      action={
        data.length > 1 ? (
          <Badge variant="muted">{data.length}</Badge>
        ) : undefined
      }
      flush
    >
      {isError ? (
        <ErrorState
          error={new Error("Sprint data is unavailable.")}
          onRetry={refetch}
          compact
        />
      ) : isLoading ? (
        <RowsSkeleton rows={3} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={Rocket}
          size="sm"
          title="No active sprint"
          description="Start a sprint from a project backlog to track progress here."
        />
      ) : (
        <div className="divide-y divide-border">
          {data.slice(0, 2).map((entry) => (
            <ActiveSprintCard
              key={entry.sprint.id}
              sprint={entry.sprint}
              projectName={entry.project.name}
              projectKey={entry.project.key}
              slug={workspace.slug}
            />
          ))}
        </div>
      )}
    </Section>
  );
}

/** Recently updated projects. */
export function RecentProjectsPanel() {
  const { workspace, projects } = useWorkspace();
  const { openMenu } = useCommandMenu();
  const recent = [...projects]
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
    .slice(0, 5);

  return (
    <Section
      title="Recent projects"
      action={
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/w/${workspace.slug}/projects`}>View all</Link>
        </Button>
      }
      flush
    >
      {recent.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          size="sm"
          title="No projects yet"
          description="Create your first project to start tracking work."
          action={
            <Button size="sm" onClick={() => openMenu("create project")}>
              <Plus />
              New project
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {recent.map((project) => (
            <li key={project.id}>
              <Link
                href={`/w/${workspace.slug}/projects/${project.key}`}
                className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60"
              >
                <ProjectGlyph project={project} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-foreground">
                    {project.name}
                  </span>
                  <span className="block truncate font-mono text-2xs text-muted-foreground">
                    {project.key}
                  </span>
                </span>
                <span className="shrink-0 text-2xs text-muted-foreground">
                  {project.issue_count} issues
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Recently updated issues, used as the workspace activity feed. */
export function RecentActivityPanel() {
  const { workspace, projects } = useWorkspace();
  const { issues, isLoading, isError, error, refetch } = useWorkspaceIssues(
    projects,
    "recent",
    {},
    { limit: 20 },
  );
  const visible = issues.slice(0, PANEL_LIMIT);

  return (
    <Section
      title="Recent activity"
      description="Latest issue updates"
      action={
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/w/${workspace.slug}/my-work?tab=recent`}>See all</Link>
        </Button>
      }
      flush
    >
      {isError ? (
        <ErrorState error={error} onRetry={refetch} compact />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Activity}
          size="sm"
          title="No recent activity"
          description="Status changes, comments and sprint updates across the workspace appear here."
        />
      ) : (
        <ul className="divide-y divide-border">
          {visible.map((issue) => (
            <li key={issue.id}>
              <Link
                href={`/w/${workspace.slug}/projects/${issue.projectKey}/issues/${issue.key}`}
                className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60"
              >
                <span className="w-16 shrink-0 font-mono text-2xs text-muted-foreground">
                  {issue.key}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                  {issue.title}
                </span>
                <span className="shrink-0 text-2xs text-muted-foreground">
                  {relativeTime(issue.updated_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Notification summary with a link to the full inbox. */
export function NotificationsSummaryPanel() {
  const { workspace } = useWorkspace();
  const query = useQuery({
    queryKey: queryKeys.notifications.list({ workspaceId: workspace.id, limit: 5 }),
    queryFn: ({ signal }) =>
      listNotifications({ workspaceId: workspace.id, limit: 5 }, signal),
    retry: false,
  });
  const items = query.data?.data ?? [];

  return (
    <Section
      title="Notifications"
      action={
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/w/${workspace.slug}/inbox`}>Inbox</Link>
        </Button>
      }
      flush
    >
      {query.isPending ? (
        <RowsSkeleton rows={3} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          size="sm"
          title="You're all caught up"
          description="Assignments, mentions and sprint updates land here."
        />
      ) : (
        <ul className="divide-y divide-border">
          {items.map((notification) => (
            <li key={notification.id} className="flex gap-2.5 px-4 py-2.5">
              {notification.actor ? (
                <UserAvatar user={notification.actor} size="sm" showTooltip={false} />
              ) : (
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Bell className="size-3" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-foreground">{notification.title}</p>
                <p className="text-2xs text-muted-foreground/80">
                  {relativeTime(notification.created_at)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
