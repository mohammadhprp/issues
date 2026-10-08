"use client";

import { Folder, FolderOpen } from "lucide-react";

import { cn } from "@/lib/utils";

import { WikiPageIcon } from "./wiki-page-icon";

export interface WikiNodeIconProps {
  /** Node kind — folders get a folder glyph, everything else an emoji/page icon. */
  kind?: "page" | "folder" | null;
  icon?: string | null;
  /** Folder open/closed state (defaults to closed). */
  expanded?: boolean;
  className?: string;
}

/** Shared icon for tree rows and headers: folder glyphs or page emoji. */
function WikiNodeIcon({ kind, icon, expanded = false, className }: WikiNodeIconProps) {
  if (kind === "folder") {
    const FolderIcon = expanded ? FolderOpen : Folder;
    return (
      <FolderIcon
        className={cn("size-4 shrink-0 text-muted-foreground", className)}
        aria-hidden="true"
      />
    );
  }
  return <WikiPageIcon icon={icon} className={className} />;
}

export { WikiNodeIcon };
