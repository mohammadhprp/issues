"use client";

import type { ColumnDef, RowSelectionState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import * as React from "react";

import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { StatusBadge } from "@/components/domain/status-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { UserAvatar } from "@/components/domain/user-avatar";
import { DataTable } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDueDate, isOverdue, relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { IssueSummary, Sprint } from "@/types";

import { labelColor } from "@/components/issues/labels";

export interface IssueTableProps {
  issues: IssueSummary[];
  sprints: Sprint[];
  isLoading?: boolean;
  emptyState: React.ReactNode;
  sort: string;
  onSortChange: (sort: string) => void;
  onOpen: (issue: IssueSummary) => void;
  rowSelection: RowSelectionState;
  onRowSelectionChange: (state: RowSelectionState) => void;
  enableSelection?: boolean;
}

function SortHeader({
  label,
  column,
  sort,
  onSortChange,
  className,
}: {
  label: string;
  column: string;
  sort: string;
  onSortChange: (sort: string) => void;
  className?: string;
}) {
  const isActive = sort === column || sort === `-${column}`;
  const isDesc = sort === `-${column}`;
  return (
    <button
      type="button"
      onClick={() => onSortChange(isActive && isDesc ? column : `-${column}`)}
      className={cn(
        "inline-flex items-center gap-1 rounded text-2xs font-medium uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground",
        isActive && "text-foreground",
        className,
      )}
    >
      {label}
      {isActive ? (
        isDesc ? (
          <ArrowDown className="size-3" />
        ) : (
          <ArrowUp className="size-3" />
        )
      ) : (
        <ChevronsUpDown className="size-3 opacity-40" />
      )}
    </button>
  );
}

/** Dense, sortable issue table. Sorting is server-side (cursor pagination). */
export function IssueTable({
  issues,
  sprints,
  isLoading,
  emptyState,
  sort,
  onSortChange,
  onOpen,
  rowSelection,
  onRowSelectionChange,
  enableSelection = true,
}: IssueTableProps) {
  const sprintById = React.useMemo(
    () => new Map(sprints.map((sprint) => [sprint.id, sprint])),
    [sprints],
  );

  const columns = React.useMemo<ColumnDef<IssueSummary, unknown>[]>(() => {
    const defs: ColumnDef<IssueSummary, unknown>[] = [];

    if (enableSelection) {
      defs.push({
        id: "select",
        enableSorting: false,
        meta: { headerClassName: "w-9" },
        header: ({ table }) => (
          <span
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            className="flex items-center"
          >
            <Checkbox
              checked={
                table.getIsAllRowsSelected()
                  ? true
                  : table.getIsSomeRowsSelected()
                    ? "indeterminate"
                    : false
              }
              onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
              aria-label="Select all issues"
            />
          </span>
        ),
        cell: ({ row }) => (
          <span
            onClick={(event) => event.stopPropagation()}
            className="flex items-center"
          >
            <Checkbox
              checked={row.getIsSelected()}
              onCheckedChange={(value) => row.toggleSelected(!!value)}
              aria-label={`Select ${row.original.key}`}
            />
          </span>
        ),
      });
    }

    defs.push(
      {
        id: "key",
        enableSorting: false,
        meta: { headerClassName: "w-[92px]" },
        header: () => (
          <SortHeader label="Key" column="key" sort={sort} onSortChange={onSortChange} />
        ),
        cell: ({ row }) => <IssueKey issueKey={row.original.key} muted />,
      },
      {
        id: "type",
        enableSorting: false,
        meta: { headerClassName: "w-8" },
        header: () => <span className="sr-only">Type</span>,
        cell: ({ row }) => <TypeIcon type={row.original.type} />,
      },
      {
        id: "title",
        enableSorting: false,
        header: () => (
          <SortHeader label="Title" column="title" sort={sort} onSortChange={onSortChange} />
        ),
        cell: ({ row }) => (
          <div className="flex min-w-[16rem] items-center gap-2">
            <span className="truncate text-sm text-foreground">{row.original.title}</span>
            {row.original.subtask_total > 0 ? (
              <span className="shrink-0 text-2xs text-muted-foreground">
                {row.original.subtask_done}/{row.original.subtask_total}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: "status",
        enableSorting: false,
        meta: { headerClassName: "w-[124px]" },
        header: () => <span>Status</span>,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "priority",
        enableSorting: false,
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
        id: "sprint",
        enableSorting: false,
        meta: { headerClassName: "w-[120px]" },
        header: () => <span>Sprint</span>,
        cell: ({ row }) => {
          const sprint = row.original.sprint_id
            ? sprintById.get(row.original.sprint_id)
            : null;
          return (
            <span className="block truncate text-xs text-muted-foreground">
              {sprint ? sprint.name : "—"}
            </span>
          );
        },
      },
      {
        id: "story_points",
        enableSorting: false,
        meta: { headerClassName: "w-12 text-center" },
        header: () => <span className="block text-center">Pts</span>,
        cell: ({ row }) => (
          <span className="block text-center font-mono text-xs tabular-nums text-muted-foreground">
            {row.original.story_points ?? "—"}
          </span>
        ),
      },
      {
        id: "labels",
        enableSorting: false,
        meta: { headerClassName: "w-[160px]" },
        header: () => <span>Labels</span>,
        cell: ({ row }) => {
          const labels = row.original.labels;
          if (labels.length === 0) {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          const visible = labels.slice(0, 2);
          const rest = labels.length - visible.length;
          return (
            <div className="flex items-center gap-1">
              {visible.map((label) => (
                <Badge key={label.id} variant="outline" className="gap-1">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: labelColor(label.color) }}
                    aria-hidden
                  />
                  <span className="max-w-[64px] truncate">{label.name}</span>
                </Badge>
              ))}
              {rest > 0 ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="text-2xs text-muted-foreground">+{rest}</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {labels
                      .slice(2)
                      .map((label) => label.name)
                      .join(", ")}
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "due_date",
        enableSorting: false,
        meta: { headerClassName: "w-[92px]" },
        header: () => (
          <SortHeader
            label="Due"
            column="due_date"
            sort={sort}
            onSortChange={onSortChange}
          />
        ),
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
        enableSorting: false,
        meta: { headerClassName: "w-[104px]" },
        header: () => (
          <SortHeader
            label="Updated"
            column="updated_at"
            sort={sort}
            onSortChange={onSortChange}
          />
        ),
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {relativeTime(row.original.updated_at)}
          </span>
        ),
      },
    );

    return defs;
  }, [enableSelection, onSortChange, sort, sprintById]);

  return (
    <DataTable
      columns={columns}
      data={issues}
      getRowId={(issue) => issue.id}
      isLoading={isLoading}
      loadingRows={12}
      emptyState={emptyState}
      onRowClick={onOpen}
      enableRowSelection={enableSelection}
      rowSelection={rowSelection}
      onRowSelectionChange={onRowSelectionChange}
      virtualize={issues.length > 40}
      estimateRowHeight={36}
      className="h-[calc(100dvh-15.5rem)]"
    />
  );
}
