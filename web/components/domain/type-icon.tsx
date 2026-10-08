"use client";

import * as React from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getIssueTypeMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";

export interface TypeIconProps extends React.HTMLAttributes<HTMLSpanElement> {
  type?: string | null;
  withTooltip?: boolean;
}

/** Issue type icon (epic/story/task/bug/subtask) with an optional tooltip. */
function TypeIcon({
  type,
  withTooltip = true,
  className,
  ...props
}: TypeIconProps) {
  const meta = getIssueTypeMeta(type);
  const Icon = meta.icon;
  const icon = (
    <span className={cn("inline-flex items-center", className)} {...props}>
      <Icon className="size-4" style={{ color: meta.color }} aria-hidden />
    </span>
  );

  if (!withTooltip) return icon;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn("inline-flex items-center", className)}
          role="img"
          aria-label={meta.label}
          {...props}
        >
          <Icon className="size-4" style={{ color: meta.color }} aria-hidden />
        </span>
      </TooltipTrigger>
      <TooltipContent>{meta.label}</TooltipContent>
    </Tooltip>
  );
}

export { TypeIcon };
