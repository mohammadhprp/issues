"use client";

import { FilePlus2, FolderPlus, FolderOpen } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { WikiNodeIcon } from "./wiki-node-icon";

export interface FolderChild {
  id: string;
  title: string;
  icon?: string | null;
  kind?: "page" | "folder";
}

export interface WikiFolderPanelProps {
  folderTitle: string;
  /** Direct children of the folder, rendered as a navigable list. */
  items: FolderChild[];
  canEdit: boolean;
  onSelect: (pageId: string) => void;
  onAddPage: () => void;
  onAddFolder?: () => void;
}

/** Lightweight panel shown when a folder (not a document) is selected. */
function WikiFolderPanel({
  folderTitle,
  items,
  canEdit,
  onSelect,
  onAddPage,
  onAddFolder,
}: WikiFolderPanelProps) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-6 py-8">
        <div className="flex items-center gap-2 text-muted-foreground">
          <FolderOpen className="size-5" />
          <span className="text-sm font-medium">This is a folder</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          “{folderTitle || "Untitled"}” groups pages and subfolders. Pick a child to open it, or add
          something new.
        </p>

        <div className="mt-5 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Contents
          </h2>
          {canEdit ? (
            <div className="flex items-center gap-1.5">
              {onAddFolder ? (
                <Button type="button" size="sm" variant="outline" onClick={onAddFolder}>
                  <FolderPlus />
                  New folder
                </Button>
              ) : null}
              <Button type="button" size="sm" onClick={onAddPage}>
                <FilePlus2 />
                New page
              </Button>
            </div>
          ) : null}
        </div>

        {items.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            This folder is empty.
          </p>
        ) : (
          <ul className="mt-3 space-y-1">
            {items.map((child) => (
              <li key={child.id}>
                <button
                  type="button"
                  onClick={() => onSelect(child.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md border border-border px-3 py-2 text-left text-sm transition-colors",
                    "hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  )}
                >
                  <WikiNodeIcon kind={child.kind} icon={child.icon} />
                  <span className="min-w-0 flex-1 truncate">{child.title || "Untitled"}</span>
                  {child.kind === "folder" ? (
                    <span className="shrink-0 text-2xs text-muted-foreground">Folder</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export { WikiFolderPanel };
