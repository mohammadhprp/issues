"use client";

import {
  ArrowUpRight,
  BookText,
  CheckCircle2,
  FolderKanban,
  Rocket,
  Settings2,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { ProgressBar } from "@/components/domain/progress-bar";
import { UserAvatar } from "@/components/domain/user-avatar";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { TeamGlyph } from "@/components/teams/team-glyph";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveSprints, useWorkspaceReport } from "@/features/home";
import { IssueRow, useWorkspaceIssues } from "@/features/work";
import { cn } from "@/lib/utils";
import type { Member } from "@/types";

import type { TeamMemberRecord, TeamRecord } from "../types";
import { MemberAvatarStack } from "./member-avatar-stack";

/** Lightweight bordered-less section: title, muted subtitle, right-side action. */
function OverviewBlock({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2.5", className)}>
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-foreground">{title}</h3>
          {description ? (
            <p className="text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action ? <div className="flex shrink-0 items-center gap-1">{action}</div> : null}
      </header>
      {children}
    </section>
  );
}

function ListShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      {children}
    </div>
  );
}

function StatTile({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 bg-card px-4 py-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-lg font-semibold tabular-nums tracking-tight text-foreground">
        {children}
      </span>
    </div>
  );
}

function StatValue({
  loading,
  error,
  value,
}: {
  loading: boolean;
  error: boolean;
  value: number;
}) {
  if (loading) return <Skeleton className="h-6 w-10" />;
  if (error) return <span className="text-muted-foreground">—</span>;
  return value;
}

function SprintMini({
  name,
  projectName,
  issueCount,
  completedCount,
  href,
}: {
  name: string;
  projectName: string;
  issueCount: number;
  completedCount: number;
  href: string;
}) {
  return (
    <div className="space-y-2 px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-foreground">
            {name}
          </span>
          <span className="block truncate text-2xs text-muted-foreground">
            {projectName}
          </span>
        </span>
        <Button variant="ghost" size="sm" asChild>
          <Link href={href}>Open</Link>
        </Button>
      </div>
      <ProgressBar
        value={completedCount}
        max={Math.max(issueCount, 1)}
        label={`${completedCount} of ${issueCount} complete`}
      />
    </div>
  );
}

interface TeamOverviewProps {
  team: TeamRecord;
  lead: Member | null;
  roster: TeamMemberRecord[];
  rosterLoading: boolean;
  rosterError: unknown;
  onRetryRoster: () => void;
  onViewMembers: () => void;
}

/** Team Overview tab (spec §14). Workspace-level data, honestly scoped. */
export function TeamOverview({
  team,
  lead,
  roster,
  rosterLoading,
  rosterError,
  onRetryRoster,
  onViewMembers,
}: TeamOverviewProps) {
  const { workspace, projects } = useWorkspace();
  const slug = workspace.slug;
  const reportQuery = useWorkspaceReport(workspace.id);
  const activeSprints = useActiveSprints(projects);
  const completedQuery = useWorkspaceIssues(projects, "recent", { status: "done" }, { limit: 20 });

  const activeProjects = React.useMemo(
    () => projects.filter((project) => project.status === "active"),
    [projects],
  );

  const resources: { label: string; description: string; href: string; icon: LucideIcon }[] = [
    {
      label: "Manage teams",
      description: "Set leads, rename, or remove teams.",
      href: `/w/${slug}/settings?section=teams`,
      icon: Settings2,
    },
    {
      label: "Workspace members",
      description: "Invite people and adjust roles.",
      href: `/w/${slug}/settings?section=members`,
      icon: Users,
    },
    {
      label: "Workspace wiki",
      description: "Docs and shared team notes.",
      href: `/w/${slug}/wiki`,
      icon: BookText,
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      {/* Hero: large tile + big title + description */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <TeamGlyph
          seed={team.id}
          label={team.key ?? team.name}
          className="size-14 rounded-xl text-xl"
        />
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              {team.name}
            </h2>
            {team.key ? (
              <Badge variant="muted" className="font-mono">
                {team.key}
              </Badge>
            ) : null}
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {team.description?.trim() || "No description yet."}
          </p>
        </div>
      </div>

      {/* Headline metrics */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
        <StatTile label="Open issues">
          <StatValue
            loading={reportQuery.isPending}
            error={reportQuery.isError}
            value={reportQuery.data?.open_issues ?? 0}
          />
        </StatTile>
        <StatTile label="Active projects">
          <StatValue loading={false} error={false} value={activeProjects.length} />
        </StatTile>
        <StatTile label="Completed">
          <StatValue
            loading={reportQuery.isPending}
            error={reportQuery.isError}
            value={reportQuery.data?.completed_issues ?? 0}
          />
        </StatTile>
        <StatTile label="Members">
          <StatValue loading={false} error={false} value={team.member_count} />
        </StatTile>
      </div>
      {reportQuery.isError ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Couldn&apos;t load workspace metrics.</span>
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            onClick={() => void reportQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {/* Members */}
      <OverviewBlock
        title="Members"
        description={`${team.member_count} ${team.member_count === 1 ? "person" : "people"} on this team`}
        action={
          <Button variant="ghost" size="sm" onClick={onViewMembers}>
            View all
          </Button>
        }
      >
        {rosterLoading ? (
          <div className="flex items-center gap-3" aria-busy="true">
            <div className="flex -space-x-1.5">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="size-7 rounded-full" />
              ))}
            </div>
            <Skeleton className="h-3.5 w-24" />
          </div>
        ) : rosterError ? (
          <ErrorState error={rosterError} onRetry={onRetryRoster} compact />
        ) : roster.length === 0 ? (
          <EmptyState
            icon={Users}
            size="sm"
            title="No members yet."
            description="Add workspace members to this team to group their work."
            className="rounded-lg border border-border bg-card"
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
            <MemberAvatarStack members={roster} />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Lead</span>
              {lead ? (
                <>
                  <UserAvatar user={lead} size="xs" />
                  <span className="text-foreground">{lead.name}</span>
                </>
              ) : (
                <span>Unassigned</span>
              )}
            </div>
          </div>
        )}
      </OverviewBlock>

      {/* Active projects */}
      <OverviewBlock
        title="Active projects"
        description="Workspace projects currently in flight"
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/w/${slug}/projects`}>All projects</Link>
          </Button>
        }
      >
        {activeProjects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            size="sm"
            title="No active projects"
            description="Projects marked active across the workspace appear here."
            className="rounded-lg border border-border bg-card"
          />
        ) : (
          <ListShell>
            <ul className="divide-y divide-border">
              {activeProjects.slice(0, 5).map((project) => (
                <li key={project.id}>
                  <Link
                    href={`/w/${slug}/projects/${project.key}/overview`}
                    className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none"
                  >
                    <span className="flex-1 truncate text-sm text-foreground">
                      {project.name}
                    </span>
                    <span className="font-mono text-2xs text-muted-foreground">
                      {project.key}
                    </span>
                    <span className="text-2xs text-muted-foreground">
                      {project.issue_count} issues
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </ListShell>
        )}
      </OverviewBlock>

      {/* Current sprint work */}
      <OverviewBlock
        title="Current sprint work"
        description="Active sprints across the workspace"
      >
        {activeSprints.isError ? (
          <ErrorState error={undefined} onRetry={activeSprints.refetch} compact />
        ) : activeSprints.isLoading ? (
          <div className="space-y-2 rounded-lg border border-border bg-card p-4">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-1.5 w-full" />
          </div>
        ) : activeSprints.data.length === 0 ? (
          <EmptyState
            icon={Rocket}
            size="sm"
            title="No active sprint"
            description="Active sprints across the workspace appear here."
            className="rounded-lg border border-border bg-card"
          />
        ) : (
          <ListShell>
            <div className="divide-y divide-border">
              {activeSprints.data.slice(0, 3).map((entry) => (
                <SprintMini
                  key={entry.sprint.id}
                  name={entry.sprint.name}
                  projectName={entry.project.name}
                  issueCount={entry.sprint.issue_count}
                  completedCount={entry.sprint.completed_count}
                  href={`/w/${slug}/projects/${entry.project.key}/sprints/${entry.sprint.id}`}
                />
              ))}
            </div>
          </ListShell>
        )}
      </OverviewBlock>

      {/* Recently completed */}
      <OverviewBlock title="Recently completed" description="Done across the workspace">
        {completedQuery.isError ? (
          <ErrorState error={completedQuery.error} onRetry={completedQuery.refetch} compact />
        ) : completedQuery.isLoading ? (
          <div className="space-y-2 rounded-lg border border-border bg-card p-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-3.5 w-full" />
            ))}
          </div>
        ) : completedQuery.issues.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            size="sm"
            title="Nothing completed yet"
            description="Recently completed issues appear here."
            className="rounded-lg border border-border bg-card"
          />
        ) : (
          <ListShell>
            <ul className="divide-y divide-border">
              {completedQuery.issues.slice(0, 5).map((issue) => (
                <li key={issue.id}>
                  <IssueRow
                    issue={issue}
                    href={`/w/${slug}/projects/${issue.projectKey}/issues/${issue.key}`}
                  />
                </li>
              ))}
            </ul>
          </ListShell>
        )}
      </OverviewBlock>

      {/* Team resources — real workspace surfaces only */}
      <OverviewBlock
        title="Team resources"
        description="Workspace tools for managing this team"
      >
        <ListShell>
          <ul className="divide-y divide-border">
            {resources.map((resource) => {
              const Icon = resource.icon;
              return (
                <li key={resource.href}>
                  <Link
                    href={resource.href}
                    className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none"
                  >
                    <span className="flex size-8 items-center justify-center rounded-md border border-border bg-muted/50 text-muted-foreground">
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-foreground">
                        {resource.label}
                      </span>
                      <span className="block truncate text-2xs text-muted-foreground">
                        {resource.description}
                      </span>
                    </span>
                    <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </ListShell>
      </OverviewBlock>
    </div>
  );
}
