import type { LucideIcon } from "lucide-react";
import * as React from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type ReportStatTone =
  | "default"
  | "primary"
  | "success"
  | "warning"
  | "destructive";

const toneText: Record<ReportStatTone, string> = {
  default: "text-foreground",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
};

export interface ReportStatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: ReportStatTone;
  /** Supplementary explanation of how the metric is defined (spec §58). */
  tooltip?: string;
  className?: string;
}

/**
 * Dense metric tile for report grids. Values are tabular so columns align and
 * the number is the loudest element (spec §12, §57).
 */
function ReportStatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  tooltip,
  className,
}: ReportStatCardProps) {
  const card = (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-2xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        {Icon ? (
          <Icon className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden />
        ) : null}
      </div>
      <span
        className={cn(
          "text-xl font-semibold leading-none tabular-nums",
          toneText[tone],
        )}
      >
        {value}
      </span>
      {hint ? (
        <span className="truncate text-2xs text-muted-foreground">{hint}</span>
      ) : null}
    </div>
  );

  if (!tooltip) return card;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{card}</TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

function ReportStatCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border bg-card p-3",
        className,
      )}
    >
      <Skeleton className="h-2.5 w-20" />
      <Skeleton className="h-6 w-12" />
      <Skeleton className="h-2 w-16" />
    </div>
  );
}

/** Grid of skeleton tiles matching {@link ReportStatCard}. */
function ReportStatGridSkeleton({
  count = 6,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6",
        className,
      )}
      aria-busy="true"
    >
      {Array.from({ length: count }).map((_, index) => (
        <ReportStatCardSkeleton key={index} />
      ))}
    </div>
  );
}

export { ReportStatCard, ReportStatCardSkeleton, ReportStatGridSkeleton };
