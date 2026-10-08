"use client";

import * as React from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface RoleGateProps {
  /** Whether the signed-in user may perform the gated action. */
  allowed: boolean;
  /** Plain-language explanation shown when the action is blocked. */
  reason: string;
  children: React.ReactNode;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
}

/**
 * UI-level RBAC affordance. The Go backend is authoritative (spec §15); this
 * only keeps destructive/admin controls from being clickable when the user
 * clearly lacks the role, and explains why via a tooltip. Blocked controls stay
 * visible so the UI is discoverable, but are inert and visually dimmed.
 */
function RoleGate({
  allowed,
  reason,
  children,
  className,
  side = "top",
}: RoleGateProps) {
  if (allowed) return <>{children}</>;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          aria-disabled="true"
          className={cn(
            "inline-flex cursor-not-allowed rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          <span className="pointer-events-none opacity-50" inert>
            {children}
          </span>
        </span>
      </TooltipTrigger>
      <TooltipContent side={side}>{reason}</TooltipContent>
    </Tooltip>
  );
}

export { RoleGate };
