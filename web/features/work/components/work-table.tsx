"use client";

import type { ColumnDef } from "@tanstack/react-table";
import * as React from "react";

import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { StatusBadge } from "@/components/domain/status-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { UserAvatar } from "@/components/domain/user-avatar";
import { DataTable } from "@/components/ui/data-table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDueDate, isOverdue, relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import { dueSortValue, priorityRank, updatedSortValue } from "../lib";
import type { WorkspaceIssue } from "../types";

export interface WorkTableProps {
  issues: WorkspaceIssue[];
  isLoading?: boolean;
  emptyState: React.ReactNode;
  onOpen: (issue: WorkspaceIssue) => void;
}

/** Cross-project issue table for My Work (spec §7.3 list/table view). */
function WorkTable({ issues, isLoading, emptyState, onOpen }: WorkTableProps) {
  const columns = React.useMemo<ColumnDef<WorkspaceIssue, unknown>[]>(
    () => [
      {
        id: "key",
        enableSorting: false,
        meta: { headerClassName: "w-[120px]" },
        header: () => <span>Issue</span>,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <TypeIcon type={row.original.type} withTooltip={false} />
            <IssueKey issueKey={row.original.key} muted />
          </div>
        ),
      },
      {
        id: "title",
        accessorFn: (row) => row.title,
        header: () => <span>Title</span>,
        cell: ({ row }) => (
          <span className="block max-w-[36rem] truncate text-sm text-foreground">
            {row.original.title}
          </span>
        ),
      },
      {
        id: "project",
        enableSorting: false,
        meta: { headerClassName: "w-[112px]" },
        header: () => <span>Project</span>,
        cell: ({ row }) => (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-block max-w-[104px] truncate rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
                {row.original.projectKey}
              </span>
            </TooltipTrigger>
            <TooltipContent>{row.original.projectName}</TooltipContent>
          </Tooltip>
        ),
      },
      {
        id: "status",
        enableSorting: false,
        meta: { headerClassName: "w-[132px]" },
        header: () => <span>Status</span>,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "priority",
        accessorFn: (row) => priorityRank(row.priority),
        meta: { headerClassName: "w-10" },
        header: () => <span className="sr-only">Priority</span>,
        cell: ({ row }) => <PriorityBadge priority={row.original.priority} variant="icon" />,
      },
      {
        id: "assignee",
        enableSorting: false,
        meta: { headerClassName: "w-10" },
        header: () => <span className="sr-only">Assignee</span>,
        cell: ({ row }) => <UserAvatar user={row.original.assignee} size="sm" />,
      },
      {
        id: "due_date",
        accessorFn: (row) => dueSortValue(row),
        meta: { headerClassName: "w-[96px]" },
        header: () => <span>Due</span>,
        cell: ({ row }) => {
          const overdue = isOverdue(row.original.due_date);
          return (
            <span
              className={cn(
                "text-xs",
                overdue ? "font-medium text-destructive" : "text-muted-foreground",
              )}
            >
              {row.original.due_date ? formatDueDate(row.original.due_date) : "—"}
            </span>
          );
        },
      },
      {
        id: "updated_at",
        accessorFn: (row) => updatedSortValue(row),
        meta: { headerClassName: "w-[104px]" },
        header: () => <span>Updated</span>,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {relativeTime(row.original.updated_at)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <DataTable
      columns={columns}
      data={issues}
      getRowId={(issue) => issue.id}
      isLoading={isLoading}
      loadingRows={12}
      emptyState={emptyState}
      onRowClick={onOpen}
      virtualize={issues.length > 40}
      estimateRowHeight={36}
    />
  );
}

export { WorkTable };
