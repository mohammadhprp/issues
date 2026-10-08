"use client";

import { Eye, Inbox, List, SearchX, Table2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import { useProjectSprints } from "@/features/projects/hooks";
import { cn } from "@/lib/utils";

import { useWorkspaceIssues, useWorkUrlState } from "../hooks";
import { WORK_TABS, workTabLabel } from "../lib";
import type { WorkTab, WorkspaceIssue } from "../types";
import { IssueRow } from "./issue-row";
import { WorkFiltersBar } from "./work-filters";
import { WorkTable } from "./work-table";

function ListSkeleton() {
  return (
    <div className="divide-y divide-border" aria-busy="true">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="flex h-10 items-center gap-3 px-4">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-3.5 w-24" />
        </div>
      ))}
    </div>
  );
}

/** My Work (spec §7.3): URL-driven tabs, filters and list/table views. */
export function MyWorkView() {
  const { workspace, projects } = useWorkspace();
  const router = useRouter();
  const { tab, view, filters, activeFilterCount, setTab, setView, setFilters, clearAll } =
    useWorkUrlState();

  const sprintsQuery = useProjectSprints(filters.project);
  const result = useWorkspaceIssues(projects, tab, filters);

  const openIssue = React.useCallback(
    (issue: WorkspaceIssue) => {
      router.push(
        `/w/${workspace.slug}/projects/${issue.projectKey}/issues/${issue.key}`,
        { scroll: false },
      );
    },
    [router, workspace.slug],
  );

  const hasFilters = activeFilterCount > 0;

  const emptyState = result.unsupported ? (
    <EmptyState
      icon={Eye}
      title="Watching isn't available yet"
      description="The API doesn't expose watcher filtering yet. Follow issues from the issue detail drawer; they'll appear here once watching is supported."
    />
  ) : hasFilters ? (
    <EmptyState
      icon={SearchX}
      title="No issues match these filters"
      description="Try widening the filters or clearing them to see more work."
      action={
        <Button variant="outline" size="sm" onClick={clearAll}>
          Clear filters
        </Button>
      }
    />
  ) : (
    <EmptyState
      icon={Inbox}
      title={tabEmptyTitle(tab)}
      description={tabEmptyDescription(tab)}
    />
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as WorkTab)}
      className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 md:p-6"
    >
      <PageHeader
        title="My Work"
        description={
          result.isLoading
            ? "Loading your work…"
            : `${result.issues.length} issue${result.issues.length === 1 ? "" : "s"} · ${workTabLabel(tab)}`
        }
        actions={
          <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
            <Toggle
              size="sm"
              pressed={view === "table"}
              onPressedChange={() => setView("table")}
              aria-label="Table view"
            >
              <Table2 />
              <span className="hidden sm:inline">Table</span>
            </Toggle>
            <Toggle
              size="sm"
              pressed={view === "list"}
              onPressedChange={() => setView("list")}
              aria-label="List view"
            >
              <List />
              <span className="hidden sm:inline">List</span>
            </Toggle>
          </div>
        }
      >
        <TabsList>
          {WORK_TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <WorkFiltersBar
          projects={projects}
          sprints={sprintsQuery.data ?? []}
          filters={filters}
          activeFilterCount={activeFilterCount}
          onFilterChange={setFilters}
          onClearAll={clearAll}
        />
      </PageHeader>

      {WORK_TABS.map((item) => (
        <TabsContent key={item.value} value={item.value} className="mt-0">
          {item.value === tab ? (
            <section className="overflow-hidden rounded-lg border border-border bg-card">
              {result.isError ? (
                <ErrorState error={result.error} onRetry={result.refetch} />
              ) : result.isLoading ? (
                <ListSkeleton />
              ) : view === "table" ? (
                <WorkTable
                  issues={result.issues}
                  emptyState={emptyState}
                  onOpen={openIssue}
                />
              ) : result.issues.length === 0 ? (
                emptyState
              ) : (
                <div className={cn("divide-y divide-border")}>
                  {result.issues.map((issue) => (
                    <IssueRow
                      key={issue.id}
                      issue={issue}
                      href={`/w/${workspace.slug}/projects/${issue.projectKey}/issues/${issue.key}`}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function tabEmptyTitle(tab: WorkTab): string {
  switch (tab) {
    case "assigned":
      return "Nothing assigned to you";
    case "created":
      return "You haven't created any issues";
    case "recent":
      return "No recent activity";
    default:
      return "Nothing here yet";
  }
}

function tabEmptyDescription(tab: WorkTab): string {
  switch (tab) {
    case "assigned":
      return "Issues assigned to you across every project will show up here.";
    case "created":
      return "Issues you reported will show up here, across every project.";
    case "recent":
      return "Recently updated issues in this workspace will show up here.";
    default:
      return "There's nothing to show yet.";
  }
}
