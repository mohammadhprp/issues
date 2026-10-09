"use client";

import { Paperclip } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { UploadedFile, WikiScope } from "../api";
import { useAttachmentUpload } from "../hooks/use-attachment-upload";

export interface AttachmentUploadHandle {
  open: () => void;
}

export interface AttachmentUploadProps {
  scope: WikiScope;
  pageId: string | null;
  onUploaded: (file: UploadedFile) => void;
  disabled?: boolean;
  /** Set false to expose only the hidden input + inline notices (toolbar use). */
  renderTrigger?: boolean;
  className?: string;
}

/**
 * Attachment uploader for a wiki page. Shows a clear inline notice when object
 * storage is not configured rather than a fake success state.
 */
const AttachmentUpload = React.forwardRef<AttachmentUploadHandle, AttachmentUploadProps>(
  function AttachmentUpload(
    { scope, pageId, onUploaded, disabled, renderTrigger = true, className },
    ref,
  ) {
    const inputRef = React.useRef<HTMLInputElement>(null);
    const { upload, status, error, notConfigured } = useAttachmentUpload(scope, pageId);

    React.useImperativeHandle(ref, () => ({
      open: () => inputRef.current?.click(),
    }));

    const handleChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const uploaded = await upload(file);
      if (uploaded) onUploaded(uploaded);
      if (inputRef.current) inputRef.current.value = "";
    };

    const busy = status === "uploading";

    return (
      <div className={cn("flex flex-col gap-1.5", className)}>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(event) => void handleChange(event)}
          aria-hidden="true"
          tabIndex={-1}
        />
        {renderTrigger ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            disabled={disabled || busy || !pageId}
            onClick={() => inputRef.current?.click()}
          >
            <Paperclip />
            {busy ? "Uploading…" : "Attach file"}
          </Button>
        ) : null}
        {notConfigured ? (
          <p
            role="status"
            className="rounded-md border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-xs text-warning"
          >
            File storage isn’t configured. Ask a workspace admin to enable S3/MinIO,
            then try again.
          </p>
        ) : null}
        {status === "error" && !notConfigured ? (
          <p role="alert" className="text-xs text-destructive">
            Upload failed{error instanceof Error ? `: ${error.message}` : "."}
          </p>
        ) : null}
      </div>
    );
  },
);

export { AttachmentUpload };
