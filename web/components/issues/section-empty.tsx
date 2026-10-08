"use client";

import type { LucideIcon } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export interface SectionEmptyProps extends React.HTMLAttributes<HTMLDivElement> {
  icon: LucideIcon;
  /** One line of muted guidance. Don't repeat the section title. */
  message: React.ReactNode;
  /** Optional inline action rendered at the end of the row. */
  action?: React.ReactNode;
}

/**
 * Compact, single-row empty state for issue-drawer sections (~36px tall).
 * A small muted icon, one line of guidance and an optional inline action keep
 * the drawer dense instead of stacking large centered placeholders.
 */
export function SectionEmpty({
  icon: Icon,
  message,
  action,
  className,
  ...props
}: SectionEmptyProps) {
  return (
    <div
      className={cn(
        "flex min-h-9 items-center gap-2 rounded-md border border-border/60 bg-muted/20 px-2.5 py-1 text-xs text-muted-foreground",
        className,
      )}
      {...props}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 leading-snug">{message}</span>
      {action ? <div className="flex shrink-0 items-center gap-1">{action}</div> : null}
    </div>
  );
}
