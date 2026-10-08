import { CalendarClock, CheckCircle2, Play, type LucideIcon } from "lucide-react";
import * as React from "react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { SprintStatus } from "@/types";

const META: Record<
  SprintStatus,
  { label: string; variant: BadgeProps["variant"]; icon: LucideIcon }
> = {
  planned: { label: "Planned", variant: "outline", icon: CalendarClock },
  active: { label: "Active", variant: "success", icon: Play },
  completed: { label: "Completed", variant: "muted", icon: CheckCircle2 },
};

export interface SprintStatusBadgeProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  status: SprintStatus;
}

/** Sprint lifecycle badge (planned → active → completed). */
function SprintStatusBadge({
  status,
  className,
  ...props
}: SprintStatusBadgeProps) {
  const meta = META[status];
  const Icon = meta.icon;
  return (
    <Badge variant={meta.variant} className={cn("gap-1", className)} {...props}>
      <Icon aria-hidden />
      {meta.label}
    </Badge>
  );
}

export { SprintStatusBadge };
