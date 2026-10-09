"use client";

import * as React from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface AdminColumn<Row> {
  id: string;
  header: string;
  /** Numeric columns (counts, dates) read better right-aligned. */
  numeric?: boolean;
  /** Optional tailwind width, e.g. `w-[140px]`. */
  width?: string;
  cell: (row: Row) => React.ReactNode;
}

export interface AdminTableProps<Row> {
  /** Screen-reader description of the table. */
  caption: string;
  columns: AdminColumn<Row>[];
  rows: Row[];
  getRowId: (row: Row) => string;
  isLoading?: boolean;
  loadingRows?: number;
  emptyState?: React.ReactNode;
  className?: string;
}

/**
 * Plain semantic table used across the admin console. Chosen over the
 * virtualized `DataTable` because admin lists are short (25 per page), need no
 * sorting, and benefit from simple, inspectable markup.
 */
function AdminTable<Row>({
  caption,
  columns,
  rows,
  getRowId,
  isLoading = false,
  loadingRows = 6,
  emptyState,
  className,
}: AdminTableProps<Row>) {
  const showEmpty = !isLoading && rows.length === 0 && Boolean(emptyState);

  return (
    <div className={cn("overflow-hidden rounded-lg border border-border bg-card", className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border text-2xs uppercase tracking-wide text-muted-foreground">
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className={cn(
                    "px-4 py-2.5 font-medium",
                    column.numeric ? "text-right" : "text-left",
                    column.width,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading
              ? Array.from({ length: loadingRows }).map((_, index) => (
                  <tr key={`skeleton-${index}`}>
                    <td colSpan={columns.length} className="px-4 py-3">
                      <Skeleton className="h-4 w-full max-w-md" />
                    </td>
                  </tr>
                ))
              : rows.map((row) => (
                  <tr key={getRowId(row)} className="hover:bg-accent/30">
                    {columns.map((column) => (
                      <td
                        key={column.id}
                        className={cn(
                          "px-4 py-2.5 align-middle",
                          column.numeric && "text-right tabular-nums",
                        )}
                      >
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {showEmpty ? emptyState : null}
    </div>
  );
}

export { AdminTable, type AdminColumn as AdminTableColumn };
