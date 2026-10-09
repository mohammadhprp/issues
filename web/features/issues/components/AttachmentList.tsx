"use client";

import { Download, Loader2, Paperclip, Upload } from "lucide-react";
import * as React from "react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { API_BASE_URL } from "@/lib/api/client";
import { formatBytes, relativeTime } from "@/lib/utils/format";
import type { Attachment } from "@/types";

import { SectionEmpty } from "@/components/issues/section-empty";
import { StorageNotice } from "@/components/issues/storage-notice";

import { useAttachmentUpload } from "../hooks";
import type { StorageAvailability } from "../types";

export interface AttachmentListProps {
  issueId: string;
  attachments: Attachment[];
  storage: StorageAvailability;
  context: { projectId: string; workspaceId: string } | null;
  disabled?: boolean;
}

/** Issue attachments with a real presign → PUT → complete upload flow. */
export function AttachmentList({
  issueId,
  attachments,
  storage,
  context,
  disabled,
}: AttachmentListProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const upload = useAttachmentUpload(issueId, context);
  const [uploading, setUploading] = React.useState(false);

  const unconfigured = storage === "unconfigured";
  const checking = storage === "checking";

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await upload.mutateAsync(file);
      }
    } catch {
      // Errors surface as toasts from the mutation.
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const hasAttachments = attachments.length > 0;
  const uploadControl = unconfigured ? null : (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        onChange={(event) => void onFiles(event.target.files)}
      />
      {checking ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" disabled>
                <Upload />
                Upload
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Checking storage…</TooltipContent>
        </Tooltip>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 text-xs"
          disabled={disabled || uploading || !context}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
          {uploading ? "Uploading…" : "Upload"}
        </Button>
      )}
    </>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Paperclip className="size-4 text-muted-foreground" aria-hidden />
          <h3 className="text-sm font-semibold text-foreground">Attachments</h3>
          {hasAttachments ? (
            <span className="text-2xs text-muted-foreground">{attachments.length}</span>
          ) : null}
        </div>
        {hasAttachments ? uploadControl : null}
      </div>

      {unconfigured ? <StorageNotice /> : null}

      {!hasAttachments ? (
        unconfigured ? null : (
          <SectionEmpty
            icon={Paperclip}
            message="Drop in screenshots, logs or documents."
            action={uploadControl}
          />
        )
      ) : (
        <ul className="divide-y divide-border/70 overflow-hidden rounded-md border border-border">
          {attachments.map((attachment) => (
            <li key={attachment.id} className="flex items-center gap-2 px-2.5 py-1.5">
              <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <a
                href={`${API_BASE_URL}${attachment.url}`}
                target="_blank"
                rel="noreferrer noopener"
                className="min-w-0 flex-1 truncate text-sm text-foreground hover:text-primary hover:underline"
              >
                {attachment.filename}
              </a>
              <span className="shrink-0 text-2xs text-muted-foreground">
                {formatBytes(attachment.size_bytes)}
              </span>
              <span className="hidden shrink-0 text-2xs text-muted-foreground sm:inline">
                {relativeTime(attachment.created_at)}
              </span>
              <UserAvatar user={attachment.uploaded_by} size="xs" />
              <a
                href={`${API_BASE_URL}${attachment.url}`}
                target="_blank"
                rel="noreferrer noopener"
                aria-label={`Download ${attachment.filename}`}
                className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Download className="size-3.5" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
