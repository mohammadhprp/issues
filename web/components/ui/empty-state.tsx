import type { LucideIcon } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  size?: "sm" | "default" | "lg";
}

/**
 * Canonical empty state (spec §36). Dense by default so it never dominates a
 * panel, but still clearly communicates what is missing and what to do next.
 */
function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  size = "default",
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center",
        size === "sm" && "gap-1.5 p-6",
        size === "default" && "gap-2 p-10",
        size === "lg" && "gap-3 p-16",
        className,
      )}
      {...props}
    >
      {Icon ? (
        <span
          className={cn(
            "flex items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground",
            size === "sm" ? "size-8" : "size-10",
          )}
        >
          <Icon className={size === "sm" ? "size-4" : "size-5"} />
        </span>
      ) : null}
      <div className="space-y-1">
        <p
          className={cn(
            "font-medium text-foreground",
            size === "sm" ? "text-sm" : "text-sm",
          )}
        >
          {title}
        </p>
        {description ? (
          <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="mt-1 flex items-center gap-2">{action}</div> : null}
    </div>
  );
}

export { EmptyState };
