"use client";

import { PieChart } from "lucide-react";
import * as React from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { ReportDistributionBucket } from "@/features/reports/api";
import { bucketColor, ratioPercent, type BucketVariant } from "@/features/reports/lib";
import { useMounted } from "@/lib/hooks/use-mounted";
import { cn } from "@/lib/utils";

interface DistributionDatum extends ReportDistributionBucket {
  color: string;
}

interface DistributionTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: DistributionDatum }>;
  total: number;
}

function DistributionTooltip({ active, payload, total }: DistributionTooltipProps) {
  const datum = payload?.[0]?.payload;
  if (!active || !datum) return null;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 flex items-center gap-1.5 font-medium text-popover-foreground">
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: datum.color }}
          aria-hidden
        />
        {datum.label}
      </p>
      <p className="text-muted-foreground">
        <span className="font-medium tabular-nums text-popover-foreground">
          {datum.count}
        </span>{" "}
        issue{datum.count === 1 ? "" : "s"} · {ratioPercent(datum.count, total)}%
      </p>
    </div>
  );
}

export interface DistributionChartProps {
  data: ReportDistributionBucket[];
  variant?: BucketVariant;
  isLoading?: boolean;
  /** Rendered when the dataset is empty or every bucket is zero. */
  emptyTitle?: string;
  emptyDescription?: string;
  /** Accessible description of the chart. */
  ariaLabel?: string;
  className?: string;
}

/**
 * Horizontal distribution bars for status/priority/type/assignee breakdowns.
 * Responsive, dark-mode aware (axes/grid use semantic tokens), and it degrades
 * to a real empty state instead of a blank chart (spec §23, §36).
 */
function DistributionChart({
  data,
  variant = "primary",
  isLoading = false,
  emptyTitle = "No data for this range",
  emptyDescription,
  ariaLabel,
  className,
}: DistributionChartProps) {
  const mounted = useMounted();

  const chartData = React.useMemo<DistributionDatum[]>(
    () =>
      data.map((bucket) => ({
        ...bucket,
        color: bucketColor(bucket.key, variant),
      })),
    [data, variant],
  );

  const total = React.useMemo(
    () => chartData.reduce((sum, bucket) => sum + bucket.count, 0),
    [chartData],
  );

  if (isLoading) {
    return <Skeleton className={cn("h-56 w-full", className)} />;
  }

  if (chartData.length === 0 || total === 0) {
    return (
      <div className={cn("flex h-56 items-center justify-center", className)}>
        <EmptyState
          size="sm"
          icon={PieChart}
          title={emptyTitle}
          description={emptyDescription}
        />
      </div>
    );
  }

  const height = Math.max(160, chartData.length * 34 + 16);

  return (
    <div
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label={
        ariaLabel ??
        `Distribution chart: ${chartData
          .map((bucket) => `${bucket.label} ${bucket.count}`)
          .join(", ")}`
      }
    >
      {mounted ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
            accessibilityLayer
          >
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              stroke="var(--border)"
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={104}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              stroke="var(--border)"
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: "var(--accent)", fillOpacity: 0.4 }}
              content={<DistributionTooltip total={total} />}
            />
            <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={18}>
              {chartData.map((bucket) => (
                <Cell key={bucket.key} fill={bucket.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <Skeleton className="h-full w-full" />
      )}
    </div>
  );
}

export { DistributionChart };
