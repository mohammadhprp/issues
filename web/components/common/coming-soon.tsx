import { Hammer } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface ComingSoonProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  className?: string;
}

/**
 * Placeholder used by feature routes that are owned by later agents. It is an
 * intentionally designed state — never a blank panel (spec §36, Rule 6).
 */
function ComingSoon({ title, description, icon: Icon = Hammer, className }: ComingSoonProps) {
  return (
    <div
      className={cn(
        "flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-card/50 p-12 text-center",
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <div className="space-y-1.5">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <Badge variant="muted">Coming soon</Badge>
        {description ? (
          <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export { ComingSoon };
