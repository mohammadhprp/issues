"use client";

import { ArrowRight, Flag, Plus } from "lucide-react";
import Link from "next/link";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { useProject } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { ProgressBar } from "@/components/domain/progress-bar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useCreateIssueContext } from "@/features/issues";

import { useProjectEpics } from "../hooks";

/** Epics list with child-issue rollups (spec §7.4 bottom). */
export function EpicsView() {
  const { project } = useProject();
  const { workspace } = useWorkspace();
  const query = useProjectEpics(project.id);
  const create = useCreateIssueContext();

  const epics = query.data?.epics ?? [];

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 p-4 md:p-6">
      <PageHeader
        title="Epics"
        description={`${epics.length} epic${epics.length === 1 ? "" : "s"} in ${project.name}.`}
        actions={
          <Button
            size="sm"
            onClick={() =>
              create.openCreate({ projectId: project.id, defaults: { type: "epic" } })
            }
          >
            <Plus />
            New epic
          </Button>
        }
      />

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        {query.isPending ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-3.5 flex-1" />
                <Skeleton className="h-1.5 w-32" />
              </div>
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : epics.length === 0 ? (
          <EmptyState
            icon={Flag}
            title="No epics yet"
            description="Create your first epic to group related work and roll up progress."
            action={
              <Button
                size="sm"
                onClick={() =>
                  create.openCreate({ projectId: project.id, defaults: { type: "epic" } })
                }
              >
                <Plus />
                New epic
              </Button>
            }
          />
        ) : (
          <div>
            <div className="flex items-center gap-3 border-b border-border px-4 py-2 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
              <span className="w-16 shrink-0">Key</span>
              <span className="flex-1">Epic</span>
              <span className="hidden w-40 shrink-0 sm:block">Progress</span>
              <span className="w-16 shrink-0 text-right">Issues</span>
              <span className="hidden w-20 shrink-0 text-right md:block">Points</span>
              <span className="w-6 shrink-0" />
            </div>
            <ul className="divide-y divide-border">
              {epics.map((epic) => {
                const pct = Math.round(epic.progress * 100);
                return (
                  <li key={epic.id}>
                    <Link
                      href={`/w/${workspace.slug}/projects/${project.key}/issues?epic=${epic.id}`}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60"
                    >
                      <span className="w-16 shrink-0 font-mono text-2xs text-muted-foreground">
                        {epic.key}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                        {epic.title}
                      </span>
                      <span className="hidden w-40 shrink-0 items-center gap-2 sm:flex">
                        <ProgressBar
                          value={epic.progress}
                          max={1}
                          size="sm"
                          label={`${pct}% complete`}
                        />
                        <span className="w-8 text-right text-2xs tabular-nums text-muted-foreground">
                          {pct}%
                        </span>
                      </span>
                      <span className="w-16 shrink-0 text-right text-2xs tabular-nums text-muted-foreground">
                        {epic.closed}/{epic.total}
                      </span>
                      <span className="hidden w-20 shrink-0 text-right text-2xs tabular-nums text-muted-foreground md:block">
                        {epic.story_points_completed}/{epic.story_points}
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
