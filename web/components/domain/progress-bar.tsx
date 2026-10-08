import * as React from "react";

import { cn } from "@/lib/utils";

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  /** Semantic tone for the fill. Defaults to the primary color. */
  tone?: "primary" | "success" | "warning" | "destructive";
  showLabel?: boolean;
  /** Accessible label; defaults to a percentage description. */
  label?: string;
  size?: "sm" | "default";
}

const toneVar: Record<NonNullable<ProgressBarProps["tone"]>, string> = {
  primary: "var(--primary)",
  success: "var(--success)",
  warning: "var(--warning)",
  destructive: "var(--destructive)",
};

/** Compact progress bar used by sprints, epics and subtask rollups. */
function ProgressBar({
  value,
  max = 100,
  tone = "primary",
  showLabel = false,
  label,
  size = "default",
  className,
  ...props
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 1 : max;
  const pct = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));

  return (
    <div className={cn("flex items-center gap-2", className)} {...props}>
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? `${pct}% complete`}
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-muted",
          size === "sm" ? "h-1" : "h-1.5",
        )}
      >
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, backgroundColor: toneVar[tone] }}
        />
      </div>
      {showLabel ? (
        <span className="w-9 shrink-0 text-right text-2xs tabular-nums text-muted-foreground">
          {pct}%
        </span>
      ) : null}
    </div>
  );
}

export { ProgressBar };
