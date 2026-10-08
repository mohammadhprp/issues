"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * Shared row chrome for every sidebar navigation destination (primary items,
 * teams, projects). Kept as a standalone helper so glyph-based rows share the
 * exact same density, active treatment and focus ring as icon rows.
 */
const NAV_ROW_BASE =
  "group flex h-7 items-center gap-2 rounded-md px-2 text-[13px] font-medium transition-colors " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

export function navRowClass(active: boolean, className?: string): string {
  return cn(
    NAV_ROW_BASE,
    active
      ? "bg-sidebar-accent text-sidebar-accent-foreground"
      : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
    className,
  );
}

/** Muted icon treatment shared by nav rows; brightens on hover/active. */
export function navIconClass(active: boolean, className?: string): string {
  return cn(
    "size-4 shrink-0",
    active
      ? "text-foreground"
      : "text-muted-foreground group-hover:text-foreground",
    className,
  );
}

export interface NavItemLinkProps {
  href: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  collapsed?: boolean;
  badge?: React.ReactNode;
  /** Numeric trailing value rendered right-aligned with tabular figures. */
  count?: number;
  shortcut?: string;
  onNavigate?: () => void;
  className?: string;
}

/** Shared sidebar navigation row (workspace + project rails). */
function NavItemLink({
  href,
  label,
  icon: Icon,
  active = false,
  collapsed = false,
  badge,
  count,
  shortcut,
  onNavigate,
  className,
}: NavItemLinkProps) {
  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={navRowClass(active, cn(collapsed && "h-8 justify-center gap-0 px-0", className))}
    >
      <Icon className={navIconClass(active)} />
      {!collapsed ? (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {shortcut ? (
            <kbd className="shrink-0 font-mono text-2xs tracking-wide text-muted-foreground/70">
              {shortcut}
            </kbd>
          ) : null}
          {typeof count === "number" ? (
            <span
              aria-hidden
              className="shrink-0 tabular-nums text-2xs text-muted-foreground"
            >
              {count}
            </span>
          ) : null}
          {badge ? <span className="shrink-0">{badge}</span> : null}
        </>
      ) : null}
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">
        {label}
        {shortcut ? (
          <span className="ml-2 font-mono text-2xs text-muted-foreground">{shortcut}</span>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}

export { NavItemLink };
