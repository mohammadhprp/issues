"use client";

import * as React from "react";

import { getStatusMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";
import type { ProjectStatus } from "@/types";

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  status?: Pick<ProjectStatus, "name" | "category"> | null;
  category?: string | null;
  name?: string | null;
  showIcon?: boolean;
}

/**
 * Status indicator: colored icon/dot **plus** a text label so color is never
 * the only signal (spec §42).
 */
function StatusBadge({
  status,
  category,
  name,
  showIcon = true,
  className,
  ...props
}: StatusBadgeProps) {
  const meta = getStatusMeta(status?.category ?? category);
  const label = status?.name ?? name ?? meta.label;
  const Icon = meta.icon;

  return (
    <span
      className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)}
      {...props}
    >
      {showIcon ? (
        <Icon className="size-3.5 shrink-0" style={{ color: meta.color }} aria-hidden />
      ) : (
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: meta.color }}
          aria-hidden
        />
      )}
      <span className="truncate text-foreground">{label}</span>
    </span>
  );
}

export { StatusBadge };
