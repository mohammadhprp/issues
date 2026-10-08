"use client";

import * as React from "react";

import {
  completeUpload,
  isStorageNotConfigured,
  presignUpload,
  type UploadedFile,
  type WikiScope,
} from "../api";

export interface AttachmentUploadState {
  status: "idle" | "uploading" | "error";
  error: unknown;
  /** True when the backend has no S3/MinIO configuration. */
  notConfigured: boolean;
}

/**
 * Presigned-upload flow: presign → direct PUT to storage → complete. When the
 * API reports `storage_not_configured` we surface it explicitly instead of
 * pretending the upload worked.
 */
export function useAttachmentUpload(scope: WikiScope, pageId: string | null) {
  const [state, setState] = React.useState<AttachmentUploadState>({
    status: "idle",
    error: null,
    notConfigured: false,
  });

  const upload = React.useCallback(
    async (file: File): Promise<UploadedFile | null> => {
      if (!pageId) return null;
      setState({ status: "uploading", error: null, notConfigured: false });
      try {
        const presign = await presignUpload({
          filename: file.name,
          mime_type: file.type || "application/octet-stream",
          size: file.size,
          entity_type: "wiki_page",
          entity_id: pageId,
          workspace_id: scope.workspaceId,
          project_id: scope.projectId ?? undefined,
        });

        const headers = new Headers(presign.headers);
        if (!headers.has("Content-Type") && file.type) {
          headers.set("Content-Type", file.type);
        }

        const put = await fetch(presign.upload_url, {
          method: "PUT",
          headers,
          body: file,
        });
        if (!put.ok) {
          throw new Error(`Storage rejected the upload (HTTP ${put.status})`);
        }

        const uploaded = await completeUpload(presign.file_id);
        setState({ status: "idle", error: null, notConfigured: false });
        return uploaded;
      } catch (error) {
        setState({
          status: "error",
          error,
          notConfigured: isStorageNotConfigured(error),
        });
        return null;
      }
    },
    [pageId, scope.projectId, scope.workspaceId],
  );

  const reset = React.useCallback(
    () => setState({ status: "idle", error: null, notConfigured: false }),
    [],
  );

  return { ...state, upload, reset };
}
