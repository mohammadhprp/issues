"use client";

import { getStatusMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";
import type { DistributionBucket } from "@/types";

export interface ProjectHealthChartProps {
  byStatus: DistributionBucket[];
  className?: string;
}

/**
 * Compact status-distribution chart. Uses the semantic status tokens so the
 * bars stay legible in light and dark themes without hardcoded colors.
 */
export function ProjectHealthChart({ byStatus, className }: ProjectHealthChartProps) {
  const total = byStatus.reduce((sum, bucket) => sum + bucket.count, 0);
  const rows = [...byStatus].sort((a, b) => b.count - a.count);

  if (rows.length === 0 || total === 0) {
    return (
      <p className={cn("text-xs text-muted-foreground", className)}>
        No issues to chart yet.
      </p>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      {rows.map((bucket) => {
        const meta = getStatusMeta(bucket.key);
        const pct = Math.round((bucket.count / total) * 100);
        return (
          <div key={bucket.key} className="flex items-center gap-2">
            <span className="w-24 shrink-0 truncate text-2xs text-muted-foreground">
              {bucket.label}
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, backgroundColor: meta.color }}
              />
            </div>
            <span className="w-8 shrink-0 text-right text-2xs tabular-nums text-muted-foreground">
              {bucket.count}
            </span>
          </div>
        );
      })}
    </div>
  );
}
