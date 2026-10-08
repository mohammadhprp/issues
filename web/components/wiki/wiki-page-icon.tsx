"use client";

import { FileText } from "lucide-react";

import { cn } from "@/lib/utils";

export interface WikiPageIconProps {
  icon: string | null | undefined;
  className?: string;
}

/** Emoji icon for a page, falling back to a neutral document glyph. */
function WikiPageIcon({ icon, className }: WikiPageIconProps) {
  if (icon && icon.trim().length > 0) {
    return (
      <span className={cn("text-base leading-none", className)} aria-hidden="true">
        {icon}
      </span>
    );
  }
  return (
    <FileText
      className={cn("size-4 shrink-0 text-muted-foreground", className)}
      aria-hidden="true"
    />
  );
}

export { WikiPageIcon };
