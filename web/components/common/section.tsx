import * as React from "react";

import { cn } from "@/lib/utils";

export interface SectionProps
  extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  /** Remove the inner padding for tables/lists that manage their own. */
  flush?: boolean;
  contentClassName?: string;
}

/** Bordered panel with a compact header, the primary layout unit of the app. */
function Section({
  title,
  description,
  action,
  flush = false,
  className,
  contentClassName,
  children,
  ...props
}: SectionProps) {
  return (
    <section
      className={cn(
        "flex flex-col overflow-hidden rounded-lg border border-border bg-card",
        className,
      )}
      {...props}
    >
      {title || action ? (
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <div className="min-w-0">
            {title ? (
              <h2 className="truncate text-sm font-semibold text-card-foreground">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="truncate text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {action ? <div className="flex shrink-0 items-center gap-1">{action}</div> : null}
        </header>
      ) : null}
      <div className={cn(flush ? "" : "p-4", "flex-1", contentClassName)}>{children}</div>
    </section>
  );
}

export { Section };
