"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface WikiToolbarButtonProps
  extends Omit<React.ComponentPropsWithoutRef<"button">, "children"> {
  /** Accessible name; doubles as the tooltip label. */
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
  active?: boolean;
  /** Skip the tooltip wrapper when the button is used as a Radix `asChild`. */
  withTooltip?: boolean;
}

/**
 * Icon-only formatting control for the wiki toolbar. Always ships an
 * accessible name and (optionally) a tooltip, per the dense-UI a11y rules.
 */
const WikiToolbarButton = React.forwardRef<HTMLButtonElement, WikiToolbarButtonProps>(
  ({ label, shortcut, icon, active, withTooltip = true, className, ...props }, ref) => {
    const button = (
      <Button
        ref={ref}
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        aria-pressed={active}
        className={cn(
          "text-muted-foreground hover:text-foreground",
          active && "bg-accent text-accent-foreground",
          className,
        )}
        {...props}
      >
        {icon}
      </Button>
    );

    if (!withTooltip) return button;

    return (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="bottom">
          <span>{label}</span>
          {shortcut ? (
            <span className="ml-1 font-mono text-muted-foreground">{shortcut}</span>
          ) : null}
        </TooltipContent>
      </Tooltip>
    );
  },
);
WikiToolbarButton.displayName = "WikiToolbarButton";

export { WikiToolbarButton };
