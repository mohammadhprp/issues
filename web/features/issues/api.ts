import { api, ApiError, type QueryValue } from "@/lib/api/client";
import type { CreateIssueInput, UpdateIssueInput as BaseUpdateIssueInput } from "@/lib/api/issues";
import type {
  CodeLink,
  ID,
  Issue,
  IssueComment,
  IssueLink,
  IssueSummary,
  ListResponse,
  Paginated,
  Sprint,
} from "@/types";

import type {
  IssueActivityEntry,
  IssueFilterState,
  PresignResult,
  StorageAvailability,
} from "./types";

/** Update payload where nullable fields use `null` to clear. */
export type UpdateIssueInput = BaseUpdateIssueInput;
export type { CreateIssueInput };

export interface IssueListQuery extends IssueFilterState {
  limit?: number;
  cursor?: string;
}

function toQuery(query: IssueListQuery): Record<string, QueryValue> {
  const out: Record<string, QueryValue> = {};
  const put = (key: string, value: QueryValue) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value)) {
      if (value.length === 0) return;
      out[key] = value.join(",");
      return;
    }
    out[key] = value;
  };
  put("status", query.status);
  put("priority", query.priority);
  put("assignee", query.assignee);
  put("reporter", query.reporter);
  put("type", query.type);
  put("sprint", query.sprint);
  put("epic", query.epic);
  put("label", query.label);
  put("due", query.due);
  put("due_from", query.due_from);
  put("due_to", query.due_to);
  put("created_from", query.created_from);
  put("created_to", query.created_to);
  put("updated_from", query.updated_from);
  put("updated_to", query.updated_to);
  put("q", query.q);
  put("sort", query.sort);
  put("limit", query.limit);
  put("cursor", query.cursor);
  return out;
}

// ------------------------------------------------------------------- issues --

export function listIssues(
  projectId: ID,
  query: IssueListQuery = {},
  signal?: AbortSignal,
): Promise<Paginated<IssueSummary>> {
  return api.get<Paginated<IssueSummary>>(`/projects/${projectId}/issues`, {
    query: toQuery(query),
    signal,
  });
}

/** `ref` may be a UUID or an issue key (e.g. `ENG-123`). */
export function getIssue(ref: ID, signal?: AbortSignal): Promise<Issue> {
  return api.get<Issue>(`/issues/${encodeURIComponent(ref)}`, { signal });
}

export function createIssue(projectId: ID, input: CreateIssueInput): Promise<Issue> {
  return api.post<Issue>(`/projects/${projectId}/issues`, input);
}

/** Empty string clears a nullable field (`assignee_id`, `sprint_id`, …). */
function normalizeUpdate(input: UpdateIssueInput): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (value === null) {
      // Nullable single-value fields are cleared with an empty string.
      out[key] = "";
      continue;
    }
    out[key] = value;
  }
  return out;
}

export function updateIssue(issueId: ID, input: UpdateIssueInput): Promise<Issue> {
  return api.patch<Issue>(`/issues/${issueId}`, normalizeUpdate(input));
}

export function deleteIssue(issueId: ID): Promise<void> {
  return api.delete<void>(`/issues/${issueId}`);
}

export type BulkOperation =
  | "status"
  | "priority"
  | "assign"
  | "label"
  | "sprint"
  | "delete";

export function bulkUpdateIssues(
  issueIds: ID[],
  op: BulkOperation,
  value: unknown,
): Promise<{ updated: number }> {
  return api.post<{ updated: number }>("/issues/bulk", {
    issue_ids: issueIds,
    op,
    value,
  });
}

// ----------------------------------------------------------------- comments --

export async function listComments(issueId: ID): Promise<IssueComment[]> {
  const res = await api.get<ListResponse<IssueComment>>(`/issues/${issueId}/comments`);
  return res.data;
}

export function createComment(issueId: ID, body: string): Promise<IssueComment> {
  return api.post<IssueComment>(`/issues/${issueId}/comments`, { body });
}

export function updateComment(
  issueId: ID,
  commentId: ID,
  body: string,
): Promise<IssueComment> {
  return api.patch<IssueComment>(`/issues/${issueId}/comments/${commentId}`, { body });
}

export function deleteComment(issueId: ID, commentId: ID): Promise<void> {
  return api.delete<void>(`/issues/${issueId}/comments/${commentId}`);
}

// ----------------------------------------------------------------- activity --

export async function listActivity(
  issueId: ID,
  limit = 100,
): Promise<IssueActivityEntry[]> {
  const res = await api.get<ListResponse<IssueActivityEntry>>(
    `/issues/${issueId}/activity`,
    { query: { limit } },
  );
  return res.data;
}

// -------------------------------------------------------------------- links --

export function createLink(
  issueId: ID,
  linkedIssueId: ID,
  relation: string,
): Promise<IssueLink> {
  return api.post<IssueLink>(`/issues/${issueId}/links`, {
    linked_issue_id: linkedIssueId,
    relation,
  });
}

export function deleteLink(issueId: ID, linkId: ID): Promise<void> {
  return api.delete<void>(`/issues/${issueId}/links/${linkId}`);
}

// --------------------------------------------------------------- code links --

export async function listCodeLinks(issueId: ID): Promise<CodeLink[]> {
  const res = await api.get<ListResponse<CodeLink>>(`/issues/${issueId}/code-links`);
  return res.data;
}

// ------------------------------------------------------------------ sprints --

export async function listSprints(projectId: ID): Promise<Sprint[]> {
  const res = await api.get<ListResponse<Sprint>>(`/projects/${projectId}/sprints`);
  return res.data;
}

// -------------------------------------------------------------- attachments --

export function presignUpload(input: {
  filename: string;
  mimeType: string;
  size: number;
  entityType: "issue" | "wiki_page" | "comment";
  entityId: ID;
  projectId: ID;
  workspaceId: ID;
}): Promise<PresignResult> {
  return api.post<PresignResult>("/storage/presign", {
    filename: input.filename,
    mime_type: input.mimeType,
    size: input.size,
    entity_type: input.entityType,
    entity_id: input.entityId,
    project_id: input.projectId,
    workspace_id: input.workspaceId,
  });
}

export function completeUpload(fileId: ID): Promise<{ file: unknown }> {
  return api.post<{ file: unknown }>("/storage/complete", { file_id: fileId });
}

/**
 * Probe whether object storage is configured without creating a file record.
 * A zero-byte upload fails validation *after* the configured check, so
 * `storage_not_configured` is the only signal we need.
 */
export async function probeStorage(input: {
  entityId: ID;
  projectId: ID;
  workspaceId: ID;
}): Promise<StorageAvailability> {
  try {
    await presignUpload({
      filename: "probe.txt",
      mimeType: "text/plain",
      size: 0,
      entityType: "issue",
      ...input,
    });
    return "available";
  } catch (error) {
    if (error instanceof ApiError && error.code === "storage_not_configured") {
      return "unconfigured";
    }
    return "available";
  }
}

/** Upload a file to the presigned URL and confirm it, attaching it to the issue. */
export async function uploadIssueAttachment(
  file: File,
  context: { entityId: ID; projectId: ID; workspaceId: ID },
): Promise<void> {
  const presigned = await presignUpload({
    filename: file.name,
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    entityType: "issue",
    ...context,
  });
  const response = await fetch(presigned.upload_url, {
    method: "PUT",
    headers: presigned.headers,
    body: file,
  });
  if (!response.ok) {
    throw new ApiError("Upload failed. Please try again.", {
      code: "upload_failed",
      status: response.status,
    });
  }
  await completeUpload(presigned.file_id);
}
