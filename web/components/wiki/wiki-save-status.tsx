"use client";

import { AlertCircle, Check, Loader2, Pencil } from "lucide-react";

import { relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import type { AutosaveStatus } from "@/features/wiki/hooks/use-wiki-autosave";

export interface WikiSaveStatusProps {
  status: AutosaveStatus;
  savedAt: string | null;
  onRetry: () => void;
  className?: string;
}

/** Compact autosave indicator with an explicit retry affordance on failure. */
function WikiSaveStatus({ status, savedAt, onRetry, className }: WikiSaveStatusProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-1.5 text-xs", className)}
    >
      {status === "saving" ? (
        <>
          <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
          <span className="text-muted-foreground">Saving…</span>
        </>
      ) : status === "dirty" ? (
        <>
          <Pencil className="size-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">Unsaved changes</span>
        </>
      ) : status === "error" ? (
        <>
          <AlertCircle className="size-3.5 text-destructive" />
          <button
            type="button"
            onClick={onRetry}
            className="font-medium text-destructive underline underline-offset-2 hover:text-destructive/80"
          >
            Couldn’t save — retry
          </button>
        </>
      ) : savedAt ? (
        <>
          <Check className="size-3.5 text-success" />
          <span className="text-muted-foreground">Saved {relativeTime(savedAt)}</span>
        </>
      ) : null}
    </span>
  );
}

export { WikiSaveStatus };
