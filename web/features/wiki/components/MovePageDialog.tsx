"use client";

import { Home } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WikiNodeIcon } from "@/components/wiki/wiki-node-icon";
import { cn } from "@/lib/utils";

import type { WikiTreeNode } from "../api";

export interface MovePageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  page: WikiTreeNode | null;
  /** Folders the page can be moved into (already excludes its own subtree). */
  folders: WikiTreeNode[];
  pending?: boolean;
  onMove: (parentId: string | null) => void;
}

/** Chooses a destination folder (or the root) for a page. */
function MovePageDialog({
  open,
  onOpenChange,
  page,
  folders,
  pending = false,
  onMove,
}: MovePageDialogProps) {
  const currentParent = page?.parent_id ?? null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Move “{page?.title ?? "page"}”</DialogTitle>
          <DialogDescription>
            Choose a folder, or move the page back to the root of this wiki.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-72 space-y-0.5 overflow-y-auto">
          <button
            type="button"
            disabled={pending || currentParent === null}
            onClick={() => onMove(null)}
            className={cn(
              "flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              currentParent === null
                ? "border-primary/40 bg-accent text-accent-foreground"
                : "border-border hover:bg-accent/60",
              pending && "cursor-not-allowed opacity-60",
            )}
          >
            <Home className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">Root of this wiki</span>
            {currentParent === null ? (
              <span className="text-2xs text-muted-foreground">Current</span>
            ) : null}
          </button>

          {folders.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
              No folders yet. Create a folder from the tree’s “+” menu.
            </p>
          ) : (
            folders.map((folder) => {
              const isCurrent = folder.id === currentParent;
              return (
                <button
                  key={folder.id}
                  type="button"
                  disabled={pending || isCurrent}
                  onClick={() => onMove(folder.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isCurrent
                      ? "border-primary/40 bg-accent text-accent-foreground"
                      : "border-border hover:bg-accent/60",
                    pending && "cursor-not-allowed opacity-60",
                  )}
                >
                  <WikiNodeIcon kind="folder" icon={folder.icon} />
                  <span className="min-w-0 flex-1 truncate">{folder.title}</span>
                  {isCurrent ? (
                    <span className="text-2xs text-muted-foreground">Current</span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { MovePageDialog };
