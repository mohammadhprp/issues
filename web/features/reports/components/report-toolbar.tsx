"use client";

import * as React from "react";

import { CsvExportButton } from "@/components/reports/csv-export-button";
import { RangePicker } from "@/components/reports/range-picker";
import { cn } from "@/lib/utils";

import type { CsvExportRequest, ReportRange } from "../api";

export interface ReportToolbarProps {
  range?: ReportRange;
  onRangeChange?: (range: ReportRange) => void;
  csv?: CsvExportRequest;
  /** Extra controls rendered before the range picker (e.g. a sprint selector). */
  children?: React.ReactNode;
  className?: string;
}

/** Shared report toolbar: extra controls, the date range, and CSV export. */
function ReportToolbar({
  range,
  onRangeChange,
  csv,
  children,
  className,
}: ReportToolbarProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {range && onRangeChange ? (
          <RangePicker range={range} onChange={onRangeChange} />
        ) : null}
      </div>
      {csv ? <CsvExportButton request={csv} /> : null}
    </div>
  );
}

export { ReportToolbar };
