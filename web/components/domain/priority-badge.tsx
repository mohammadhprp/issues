"use client";

import * as React from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getPriorityMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";

export interface PriorityBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  priority?: string | null;
  variant?: "full" | "icon";
  hideLabel?: boolean;
}

/** Priority indicator — icon + label, or icon-only with tooltip. */
function PriorityBadge({
  priority,
  variant = "full",
  hideLabel = false,
  className,
  ...props
}: PriorityBadgeProps) {
  const meta = getPriorityMeta(priority);
  const Icon = meta.icon;

  if (variant === "icon") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn("inline-flex items-center", className)}
            role="img"
            aria-label={`Priority: ${meta.label}`}
            {...props}
          >
            <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />
          </span>
        </TooltipTrigger>
        <TooltipContent>Priority: {meta.label}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <span
      className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)}
      {...props}
    >
      <Icon className="size-3.5 shrink-0" style={{ color: meta.color }} aria-hidden />
      {!hideLabel ? (
        <span className="truncate text-muted-foreground">{meta.label}</span>
      ) : null}
    </span>
  );
}

export { PriorityBadge };
