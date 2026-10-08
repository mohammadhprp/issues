"use client";

import * as React from "react";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface IconButtonProps extends Omit<ButtonProps, "children" | "size"> {
  /** Accessible name. Also used as the tooltip label. */
  label: string;
  icon: React.ReactNode;
  /** Optional secondary description shown under the label. */
  description?: string;
  side?: "top" | "right" | "bottom" | "left";
  size?: ButtonProps["size"];
}

/**
 * Icon-only button that always ships a tooltip *and* an accessible name, as
 * required for dense UI (spec §42, §57).
 */
const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    { label, icon, description, className, side = "bottom", size = "icon", ...props },
    ref,
  ) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={ref}
          size={size}
          aria-label={label}
          className={cn("text-muted-foreground hover:text-foreground", className)}
          {...props}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side={side}>
        <span>{label}</span>
        {description ? (
          <span className="block text-muted-foreground">{description}</span>
        ) : null}
      </TooltipContent>
    </Tooltip>
  ),
);
IconButton.displayName = "IconButton";

export { IconButton };
