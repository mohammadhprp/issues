"use client";

import { Activity } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPoints } from "@/features/reports/lib";
import { useMounted } from "@/lib/hooks/use-mounted";
import { cn } from "@/lib/utils";

export interface TrendPoint {
  label: string;
  value: number;
}

interface TrendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: TrendPoint }>;
  valueSuffix?: string;
}

function TrendTooltip({ active, payload, valueSuffix }: TrendTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-popover-foreground">{point.label}</p>
      <p className="text-muted-foreground">
        <span className="font-medium tabular-nums text-popover-foreground">
          {formatPoints(point.value)}
        </span>
        {valueSuffix ? ` ${valueSuffix}` : ""}
      </p>
    </div>
  );
}

export interface TrendChartProps {
  data: TrendPoint[];
  variant?: "bar" | "line";
  /** Semantic color for the series (CSS variable). */
  color?: string;
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Unit appended in the tooltip, e.g. `points`. */
  valueSuffix?: string;
  ariaLabel?: string;
  height?: number;
  className?: string;
}

/**
 * Single-series trend chart for velocity and delivery history. Handles empty
 * datasets with a real empty state (spec §12 PO report, §36).
 */
function TrendChart({
  data,
  variant = "bar",
  color = "var(--primary)",
  isLoading = false,
  emptyTitle = "No trend data yet",
  emptyDescription,
  valueSuffix,
  ariaLabel,
  height = 220,
  className,
}: TrendChartProps) {
  const mounted = useMounted();

  if (isLoading) {
    return (
      <Skeleton className={cn("w-full", className)} style={{ height }} />
    );
  }

  if (data.length === 0) {
    return (
      <div
        className={cn("flex items-center justify-center", className)}
        style={{ height }}
      >
        <EmptyState
          size="sm"
          icon={Activity}
          title={emptyTitle}
          description={emptyDescription}
        />
      </div>
    );
  }

  const sharedAxes = (
    <>
      <CartesianGrid
        strokeDasharray="3 3"
        stroke="var(--border)"
        vertical={false}
      />
      <XAxis
        dataKey="label"
        tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
        stroke="var(--border)"
        tickMargin={8}
        minTickGap={12}
      />
      <YAxis
        tickFormatter={(value: number) => formatPoints(value)}
        tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
        stroke="var(--border)"
        width={36}
        allowDecimals={false}
      />
      <Tooltip
        cursor={{ fill: "var(--accent)", fillOpacity: 0.4 }}
        content={<TrendTooltip valueSuffix={valueSuffix} />}
      />
    </>
  );

  return (
    <div
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label={ariaLabel ?? "Trend chart"}
    >
      {mounted ? (
        <ResponsiveContainer width="100%" height="100%">
          {variant === "line" ? (
            <LineChart
              data={data}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              accessibilityLayer
            >
              {sharedAxes}
              <Line
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={2}
                dot={{ r: 2, strokeWidth: 0, fill: color }}
                activeDot={{ r: 4, strokeWidth: 0 }}
              />
            </LineChart>
          ) : (
            <BarChart
              data={data}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              accessibilityLayer
            >
              {sharedAxes}
              <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          )}
        </ResponsiveContainer>
      ) : (
        <Skeleton className="h-full w-full" />
      )}
    </div>
  );
}

export { TrendChart };
