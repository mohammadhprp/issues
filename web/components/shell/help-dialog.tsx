"use client";

import * as React from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";

const SHORTCUTS: Array<{ keys: string; label: string }> = [
  { keys: "⌘ K / Ctrl K", label: "Open command menu" },
  { keys: "C", label: "Quick create issue" },
  { keys: "N", label: "New issue in current project" },
  { keys: "G then B", label: "Go to board" },
  { keys: "G then L", label: "Go to backlog" },
  { keys: "G then S", label: "Go to sprints" },
  { keys: "G then I", label: "Go to issues" },
  { keys: "/", label: "Command menu inside editors" },
];

export interface HelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Keyboard-shortcut reference. Keeps Help honest instead of a dead link. */
function HelpDialog({ open, onOpenChange }: HelpDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Shortcuts are ignored while you are typing in a field.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-0.5">
          {SHORTCUTS.map((shortcut, index) => (
            <React.Fragment key={shortcut.keys}>
              {index > 0 ? <Separator className="opacity-60" /> : null}
              <div className="flex items-center justify-between py-2">
                <span className="text-sm text-foreground">{shortcut.label}</span>
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
                  {shortcut.keys}
                </kbd>
              </div>
            </React.Fragment>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { HelpDialog };
