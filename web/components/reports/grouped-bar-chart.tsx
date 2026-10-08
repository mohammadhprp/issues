"use client";

import { BarChart3 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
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

export interface GroupedBarSeries {
  /** Data key in each row. */
  key: string;
  label: string;
  /** Semantic color (CSS variable). */
  color: string;
}

export interface GroupedBarDatum {
  label: string;
  [seriesKey: string]: string | number;
}

interface GroupedTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
  }>;
  series: GroupedBarSeries[];
}

function GroupedTooltip({ active, payload, series }: GroupedTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const label = (payload[0] as { payload?: GroupedBarDatum })?.payload?.label;
  const colorFor = (key?: string) =>
    series.find((item) => item.key === key)?.color ?? "var(--muted-foreground)";
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
      {label ? (
        <p className="mb-1.5 font-medium text-popover-foreground">{label}</p>
      ) : null}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.dataKey}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: colorFor(entry.dataKey) }}
                aria-hidden
              />
              {entry.name}
            </span>
            <span className="font-medium tabular-nums text-popover-foreground">
              {formatPoints(entry.value ?? 0)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface GroupedBarChartProps {
  data: GroupedBarDatum[];
  series: GroupedBarSeries[];
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  ariaLabel?: string;
  height?: number;
  className?: string;
}

/**
 * Multi-series grouped bars (e.g. assigned vs completed per member, or project
 * open/completed/overdue). Colors come from semantic tokens only.
 */
function GroupedBarChart({
  data,
  series,
  isLoading = false,
  emptyTitle = "No data for this range",
  emptyDescription,
  ariaLabel,
  height = 260,
  className,
}: GroupedBarChartProps) {
  const mounted = useMounted();

  if (isLoading) {
    return <Skeleton className={cn("w-full", className)} style={{ height }} />;
  }

  if (data.length === 0) {
    return (
      <div
        className={cn("flex items-center justify-center", className)}
        style={{ height }}
      >
        <EmptyState
          size="sm"
          icon={BarChart3}
          title={emptyTitle}
          description={emptyDescription}
        />
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center gap-4">
        {series.map((item) => (
          <span
            key={item.key}
            className="flex items-center gap-1.5 text-2xs text-muted-foreground"
          >
            <span
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: item.color }}
              aria-hidden
            />
            {item.label}
          </span>
        ))}
      </div>
      <div
        className="w-full"
        style={{ height }}
        role="img"
        aria-label={ariaLabel ?? "Grouped bar chart"}
      >
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 4, right: 12, left: -12, bottom: 0 }}
              accessibilityLayer
            >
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
                minTickGap={8}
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
                content={<GroupedTooltip series={series} />}
              />
              {series.map((item) => (
                <Bar
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  fill={item.color}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={26}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Skeleton className="h-full w-full" />
        )}
      </div>
    </div>
  );
}

export { GroupedBarChart };
