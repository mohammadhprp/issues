"use client";

import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { useProject } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { PageHeader } from "@/components/common/page-header";
import type { IssueSummary } from "@/types";

import { IssueBoard } from "./IssueBoard";
import { IssueDrawer } from "./IssueDrawer";
import { IssueFilters } from "./IssueFilters";
import { IssueList } from "./IssueList";
import { useCreateIssueContext } from "./CreateIssueProvider";
import {
  useBulkIssues,
  useFlattenedIssues,
  useIssueList,
  useProjectIssues,
  useProjectSprints,
} from "../hooks";
import { useIssueFilters } from "../lib/filters";

export interface IssuesViewProps {
  /** Present when the route is the deep-linked issue detail. */
  issueKey?: string;
}

/**
 * The Issues experience: URL-driven filters, list/board views and the
 * deep-linkable detail drawer. Rendered by both the list and detail routes so
 * the drawer always has the list underneath it.
 */
export function IssuesView({ issueKey }: IssuesViewProps) {
  const { project, statuses, labels } = useProject();
  const { workspace, members } = useWorkspace();
  const router = useRouter();
  const searchParams = useSearchParams();
  const create = useCreateIssueContext();

  const {
    filters,
    view,
    sort,
    activeFilterCount,
    setFilters,
    clearFilter,
    clearAll,
    setView,
    setSort,
  } = useIssueFilters();

  const sprintsQuery = useProjectSprints(project.id);
  const sprints = sprintsQuery.data ?? [];

  const projectIssuesQuery = useProjectIssues(project.id);
  const epics = React.useMemo(
    () => (projectIssuesQuery.data?.data ?? []).filter((item) => item.type === "epic"),
    [projectIssuesQuery.data],
  );

  const listQuery = useIssueList(project.id, filters);
  const issues = useFlattenedIssues(listQuery.data);

  const bulk = useBulkIssues(project.id);

  const base = `/w/${workspace.slug}/projects/${project.key}/issues`;
  const search = searchParams.toString();
  const suffix = search ? `?${search}` : "";

  const openIssue = React.useCallback(
    (issue: IssueSummary) => {
      router.push(`${base}/${issue.key}${suffix}`, { scroll: false });
    },
    [base, router, suffix],
  );

  const closeDrawer = React.useCallback(() => {
    router.push(`${base}${suffix}`, { scroll: false });
  }, [base, router, suffix]);

  const hasFilters = activeFilterCount > 0 || Boolean(filters.q);

  return (
    <div className="space-y-3 p-4 md:p-5">
      <PageHeader
        title="Issues"
        description={
          listQuery.isPending
            ? "Loading issues…"
            : `${issues.length}${listQuery.hasNextPage ? "+" : ""} issue${issues.length === 1 ? "" : "s"}`
        }
      >
        <IssueFilters
          statuses={statuses}
          labels={labels}
          members={members}
          sprints={sprints}
          epics={epics}
          filters={filters}
          sort={sort}
          activeFilterCount={activeFilterCount}
          onFilterChange={setFilters}
          onClearFilter={clearFilter}
          onClearAll={clearAll}
          onSortChange={setSort}
          view={view}
          onViewChange={setView}
          onCreate={() => create.openCreate()}
        />
      </PageHeader>

      {view === "board" ? (
        <IssueBoard
          issues={issues}
          statuses={statuses}
          isLoading={listQuery.isPending}
          onOpen={openIssue}
        />
      ) : (
        <IssueList
          issues={issues}
          statuses={statuses}
          labels={labels}
          members={members}
          sprints={sprints}
          isLoading={listQuery.isPending}
          isError={listQuery.isError}
          error={listQuery.error}
          onRetry={() => void listQuery.refetch()}
          hasNextPage={Boolean(listQuery.hasNextPage)}
          isFetchingNextPage={listQuery.isFetchingNextPage}
          onLoadMore={() => void listQuery.fetchNextPage()}
          sort={sort}
          onSortChange={setSort}
          onOpen={openIssue}
          onBulk={(args, issueIds) =>
            bulk.mutate({
              issueIds,
              op: args.op,
              value: args.value,
              patch: args.patch,
            })
          }
          bulkPending={bulk.isPending}
          hasFilters={hasFilters}
          onClearFilters={clearAll}
          onCreate={() => create.openCreate()}
        />
      )}

      {issueKey ? (
        <IssueDrawer
          key={issueKey}
          issueRef={issueKey}
          project={project}
          workspaceId={workspace.id}
          statuses={statuses}
          labels={labels}
          members={members}
          sprints={sprints}
          onClose={closeDrawer}
          onOpenIssue={openIssue}
        />
      ) : null}
    </div>
  );
}
