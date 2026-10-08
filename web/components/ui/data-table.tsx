"use client";

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import * as React from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  getRowId?: (row: TData) => string;
  isLoading?: boolean;
  loadingRows?: number;
  emptyState?: React.ReactNode;
  onRowClick?: (row: TData) => void;
  enableRowSelection?: boolean;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: (state: RowSelectionState) => void;
  /** Virtualize the body — use for long issue lists (spec §43). */
  virtualize?: boolean;
  estimateRowHeight?: number;
  maxHeight?: number;
  stickyHeader?: boolean;
  className?: string;
}

/**
 * Dense, sortable table built on TanStack Table with optional virtualization.
 * Feature agents supply `columns`; this component owns selection, sorting,
 * sticky headers and loading/empty presentation.
 */
function DataTable<TData>({
  columns,
  data,
  getRowId,
  isLoading = false,
  loadingRows = 8,
  emptyState,
  onRowClick,
  enableRowSelection = false,
  rowSelection,
  onRowSelectionChange,
  virtualize = false,
  estimateRowHeight = 40,
  maxHeight,
  stickyHeader = true,
  className,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      ...(rowSelection ? { rowSelection } : {}),
    },
    onSortingChange: setSorting,
    onRowSelectionChange: onRowSelectionChange
      ? (updater) => {
          const next =
            typeof updater === "function"
              ? updater(rowSelection ?? {})
              : updater;
          onRowSelectionChange(next);
        }
      : undefined,
    enableRowSelection,
    getRowId: getRowId ? (row) => getRowId(row) : undefined,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => estimateRowHeight,
    overscan: 10,
    enabled: virtualize,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const paddingTop = virtualize && virtualItems.length > 0 ? virtualItems[0]?.start ?? 0 : 0;
  const lastItem = virtualItems[virtualItems.length - 1];
  const paddingBottom =
    virtualize && lastItem ? virtualizer.getTotalSize() - lastItem.end : 0;

  const renderRow = (row: (typeof rows)[number]) => (
    <tr
      key={row.id}
      data-state={row.getIsSelected() ? "selected" : undefined}
      tabIndex={onRowClick ? 0 : undefined}
      onClick={onRowClick ? () => onRowClick(row.original) : undefined}
      onKeyDown={
        onRowClick
          ? (event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onRowClick(row.original);
              }
            }
          : undefined
      }
      className={cn(
        "group border-b border-border/70 transition-colors last:border-b-0",
        onRowClick && "cursor-pointer hover:bg-accent/60 focus-visible:bg-accent/60",
        row.getIsSelected() && "bg-accent/50",
      )}
    >
      {row.getVisibleCells().map((cell) => (
        <td key={cell.id} className="h-9 px-3 align-middle text-sm">
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </td>
      ))}
    </tr>
  );

  return (
    <div
      ref={scrollRef}
      className={cn("relative overflow-auto", className)}
      style={maxHeight ? { maxHeight } : undefined}
    >
      <table className="w-full border-collapse text-left">
        <thead
          className={cn(
            stickyHeader && "sticky top-0 z-10 bg-background shadow-[0_1px_0_var(--border)]",
          )}
        >
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const sortable = header.column.getCanSort();
                const sorted = header.column.getIsSorted();
                const meta = header.column.columnDef.meta as
                  | { headerClassName?: string }
                  | undefined;
                return (
                  <th
                    key={header.id}
                    scope="col"
                    className={cn(
                      "h-8 whitespace-nowrap px-3 text-2xs font-medium uppercase tracking-wide text-muted-foreground",
                      meta?.headerClassName,
                    )}
                  >
                    {header.isPlaceholder ? null : sortable ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="group inline-flex items-center gap-1 rounded text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === "asc" ? (
                          <ArrowUp className="size-3" />
                        ) : sorted === "desc" ? (
                          <ArrowDown className="size-3" />
                        ) : (
                          <ChevronsUpDown className="size-3 opacity-0 group-hover:opacity-60" />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {isLoading ? (
            Array.from({ length: loadingRows }).map((_, index) => (
              <tr key={index} className="border-b border-border/70">
                {columns.map((column, columnIndex) => (
                  <td key={column.id ?? columnIndex} className="h-9 px-3">
                    <Skeleton className="h-3.5 w-full max-w-[160px]" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="p-0">
                {emptyState}
              </td>
            </tr>
          ) : (
            <>
              {paddingTop > 0 ? (
                <tr aria-hidden="true" style={{ height: paddingTop }}>
                  <td colSpan={columns.length} />
                </tr>
              ) : null}
              {(virtualize ? virtualItems.map((item) => rows[item.index]) : rows)
                .filter((row): row is (typeof rows)[number] => Boolean(row))
                .map(renderRow)}
              {paddingBottom > 0 ? (
                <tr aria-hidden="true" style={{ height: paddingBottom }}>
                  <td colSpan={columns.length} />
                </tr>
              ) : null}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

export { DataTable };
