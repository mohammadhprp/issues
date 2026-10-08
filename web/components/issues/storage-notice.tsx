"use client";

import { AlertTriangle } from "lucide-react";

import { cn } from "@/lib/utils";

export interface StorageNoticeProps {
  className?: string;
}

/** Shown when object storage is not configured — never fake uploads. */
export function StorageNotice({ className }: StorageNoticeProps) {
  return (
    <div
      role="note"
      className={cn(
        "flex items-start gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <p>
        File storage isn&apos;t configured on this server. Attachments are disabled until an
        administrator connects S3-compatible storage.
      </p>
    </div>
  );
}
