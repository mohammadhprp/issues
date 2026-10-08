"use client";

import { format, isValid, parseISO } from "date-fns";
import { TrendingDown } from "lucide-react";
import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useMounted } from "@/lib/hooks/use-mounted";
import { cn } from "@/lib/utils";

import type { SprintBurndownPoint } from "../api";
import { formatPoints, formatSprintDate } from "../lib";

interface BurndownTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: SprintBurndownPoint }>;
}

function TooltipRow({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: color }}
          aria-hidden
        />
        {label}
      </span>
      <span className="font-medium tabular-nums text-popover-foreground">
        {formatPoints(value)}
      </span>
    </div>
  );
}

/** Dark-mode-aware custom tooltip using popover semantic tokens. */
function BurndownTooltip({ active, payload }: BurndownTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-medium text-popover-foreground">
        {formatSprintDate(point.date)}
      </p>
      <div className="space-y-1">
        <TooltipRow
          label="Remaining"
          value={point.remaining}
          color="var(--primary)"
        />
        <TooltipRow
          label="Completed"
          value={point.completed}
          color="var(--success)"
        />
        <TooltipRow
          label="Ideal"
          value={point.ideal}
          color="var(--muted-foreground)"
        />
      </div>
    </div>
  );
}

function formatTick(value: string | number): string {
  const raw = String(value);
  const date = parseISO(raw);
  return isValid(date) ? format(date, "d MMM") : raw;
}

function LegendItem({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 text-2xs text-muted-foreground">
      <span
        className={cn("h-0.5 w-4 rounded-full", dashed && "opacity-70")}
        style={{
          backgroundImage: dashed
            ? `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 7px)`
            : undefined,
          backgroundColor: dashed ? undefined : color,
        }}
        aria-hidden
      />
      {label}
    </span>
  );
}

export interface BurndownChartProps {
  points: SprintBurndownPoint[];
  isLoading?: boolean;
  className?: string;
}

/**
 * Sprint burndown: remaining story points against the ideal straight line.
 * Responsive and theme-aware — all colors come from semantic CSS variables so
 * dark mode follows automatically (spec §23).
 */
function BurndownChart({ points, isLoading = false, className }: BurndownChartProps) {
  const mounted = useMounted();
  const reactId = React.useId();
  const gradientId = `sprint-burndown-${reactId.replace(/:/g, "")}`;

  if (isLoading) {
    return <Skeleton className={cn("h-64 w-full", className)} />;
  }

  if (points.length < 2) {
    return (
      <div className={cn("flex h-64 items-center justify-center", className)}>
        <EmptyState
          size="sm"
          icon={TrendingDown}
          title="Burndown unavailable"
          description="A burndown appears once the sprint has a start and end date."
        />
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center gap-4">
        <LegendItem color="var(--primary)" label="Remaining points" />
        <LegendItem color="var(--muted-foreground)" label="Ideal" dashed />
      </div>
      <div
        className="h-64 w-full"
        role="img"
        aria-label="Sprint burndown chart: remaining story points versus the ideal line across the sprint dates"
      >
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={points}
              margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              accessibilityLayer
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--primary)"
                    stopOpacity={0.28}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--primary)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--border)"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                tickFormatter={formatTick}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                stroke="var(--border)"
                tickMargin={8}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={(value: number) => formatPoints(value)}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                stroke="var(--border)"
                width={40}
                allowDecimals={false}
              />
              <Tooltip
                content={<BurndownTooltip />}
                cursor={{ stroke: "var(--border)" }}
              />
              <Area
                type="monotone"
                dataKey="remaining"
                name="Remaining"
                stroke="var(--primary)"
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                dot={false}
                activeDot={{ r: 3, strokeWidth: 0 }}
              />
              <Line
                type="monotone"
                dataKey="ideal"
                name="Ideal"
                stroke="var(--muted-foreground)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                activeDot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <Skeleton className="h-full w-full" />
        )}
      </div>
    </div>
  );
}

export { BurndownChart };
