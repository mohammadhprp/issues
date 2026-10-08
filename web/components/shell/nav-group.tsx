"use client";

import { ChevronRight } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export interface NavGroupProps {
  /** Stable id used to wire `aria-controls` and persist collapse state. */
  id: string;
  label: string;
  open: boolean;
  onToggle: () => void;
  /** Optional trailing count shown when the group is expanded. */
  count?: number;
  children: React.ReactNode;
}

/**
 * Collapsible sidebar section. The header is a real button with
 * `aria-expanded`/`aria-controls` so it is keyboard operable; contents are
 * unmounted while collapsed to keep the DOM light.
 */
function NavGroup({ id, label, open, onToggle, count, children }: NavGroupProps) {
  const regionId = `sidebar-group-${id}`;

  return (
    <div className="pt-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={regionId}
        className="group flex h-6 w-full items-center gap-1.5 rounded px-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground/90 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <ChevronRight
          className={cn(
            "size-3 shrink-0 transition-transform duration-150",
            open && "rotate-90",
          )}
        />
        <span className="truncate">{label}</span>
        {typeof count === "number" ? (
          <span className="ml-auto tabular-nums text-muted-foreground/60">
            {count}
          </span>
        ) : null}
      </button>
      <div id={regionId} hidden={!open} className="mt-0.5 space-y-0.5">
        {open ? children : null}
      </div>
    </div>
  );
}

export { NavGroup };
