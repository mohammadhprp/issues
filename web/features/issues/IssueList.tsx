"use client";

import type { RowSelectionState } from "@tanstack/react-table";
import { Inbox, Loader2, SearchX } from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ApiError } from "@/lib/api/client";
import type { IssueSummary, Label, Member, ProjectStatus, Sprint } from "@/types";

import { BulkActionBar, type BulkApplyArgs } from "@/components/issues/bulk-action-bar";

import { IssueTable } from "./IssueTable";

export interface IssueListProps {
  issues: IssueSummary[];
  statuses: ProjectStatus[];
  labels: Label[];
  members: Member[];
  sprints: Sprint[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  sort: string;
  onSortChange: (sort: string) => void;
  onOpen: (issue: IssueSummary) => void;
  onBulk: (args: BulkApplyArgs, issueIds: string[]) => void;
  bulkPending: boolean;
  hasFilters: boolean;
  onClearFilters: () => void;
  onCreate: () => void;
}

/** Dense issue list with selection, bulk actions and cursor pagination. */
export function IssueList({
  issues,
  statuses,
  labels,
  members,
  sprints,
  isLoading,
  isError,
  error,
  onRetry,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  sort,
  onSortChange,
  onOpen,
  onBulk,
  bulkPending,
  hasFilters,
  onClearFilters,
  onCreate,
}: IssueListProps) {
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});

  const visibleIds = React.useMemo(() => new Set(issues.map((issue) => issue.id)), [issues]);

  const selectedIds = React.useMemo(
    () => Object.keys(rowSelection).filter((id) => rowSelection[id] && visibleIds.has(id)),
    [rowSelection, visibleIds],
  );

  const emptyState = hasFilters ? (
    <EmptyState
      icon={SearchX}
      title="No issues match these filters."
      description="Try removing a filter or searching for something else."
      action={
        <Button variant="outline" size="sm" onClick={onClearFilters}>
          Clear filters
        </Button>
      }
    />
  ) : (
    <EmptyState
      icon={Inbox}
      title="No issues yet."
      description="Create the first issue to get this project moving."
      action={
        <Button size="sm" onClick={onCreate}>
          Create issue
        </Button>
      }
    />
  );

  if (isError && issues.length === 0) {
    return (
      <ErrorState
        error={error}
        onRetry={error instanceof ApiError && error.isNotFound ? undefined : onRetry}
        className="py-16"
      />
    );
  }

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <IssueTable
          issues={issues}
          sprints={sprints}
          isLoading={isLoading}
          emptyState={emptyState}
          sort={sort}
          onSortChange={onSortChange}
          onOpen={onOpen}
          rowSelection={rowSelection}
          onRowSelectionChange={setRowSelection}
        />
      </div>

      <div className="flex items-center justify-between px-1">
        <span className="text-2xs text-muted-foreground">
          {issues.length} issue{issues.length === 1 ? "" : "s"} loaded
          {selectedIds.length > 0 ? ` · ${selectedIds.length} selected` : ""}
        </span>
        {hasNextPage ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onLoadMore}
            disabled={isFetchingNextPage}
          >
            {isFetchingNextPage ? <Loader2 className="animate-spin" /> : null}
            {isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </div>

      <BulkActionBar
        count={selectedIds.length}
        statuses={statuses}
        members={members}
        labels={labels}
        sprints={sprints}
        pending={bulkPending}
        onClear={() => setRowSelection({})}
        onApply={(args) => {
          onBulk(args, selectedIds);
          setRowSelection({});
        }}
      />
    </div>
  );
}
