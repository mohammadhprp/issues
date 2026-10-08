/**
 * Wiki + attachment API surface.
 *
 * Every call goes through the shared typed client (`@/lib/api/client`), so
 * session cookies, request IDs and the canonical error envelope are handled
 * centrally. Keeping wiki endpoints here (rather than in `lib/api`) preserves
 * the feature ownership boundary described in the build spec (§53).
 */

import { api, API_BASE_URL } from "@/lib/api/client";
import type { ID, ListResponse, Team, UserSummary, WikiPage, WikiPageSummary } from "@/types";

export type WikiScopeKind = "workspace" | "project";

/** Tree nodes are either a document page or a container folder. */
export type WikiNodeKind = "page" | "folder";

/** Who a page is visible to. */
export type WikiVisibility = "workspace" | "private" | "team" | "users";

/** Metadata added to wiki nodes by the folders/tags/sharing backend work. */
export interface WikiNodeMeta {
  kind: WikiNodeKind;
  tags: string[];
  visibility: WikiVisibility;
}

export interface WikiScope {
  kind: WikiScopeKind;
  workspaceId: ID;
  /** `null` for the workspace-root wiki. */
  projectId: ID | null;
}

/**
 * A page summary plus its nested children, as returned by the tree endpoints.
 *
 * The `kind`/`tags`/`visibility` fields are optional here so cached trees and
 * fixtures from before the backend rollout still type-check; use the
 * {@link isFolder} / {@link nodeTags} helpers at read time.
 */
export interface WikiTreeNode extends WikiPageSummary {
  kind?: WikiNodeKind;
  tags?: string[];
  visibility?: WikiVisibility;
  children: WikiTreeNode[];
}

/** Full page detail, including the folder/tag/visibility metadata. */
export interface WikiPageDetail extends WikiPage {
  kind?: WikiNodeKind;
  tags?: string[];
  visibility?: WikiVisibility;
}

interface RawWikiSummary extends WikiPageSummary {
  kind?: WikiNodeKind;
  tags?: string[];
  visibility?: WikiVisibility;
  children?: RawWikiSummary[];
}

function toTreeNode(raw: RawWikiSummary): WikiTreeNode {
  return {
    ...raw,
    tags: raw.tags ?? [],
    children: (raw.children ?? []).map(toTreeNode),
  };
}

/** True when a node represents a folder rather than a document. */
export function isFolder(node: Pick<WikiTreeNode, "kind">): boolean {
  return node.kind === "folder";
}

/** Tags for a node, defaulting to an empty list. */
export function nodeTags(node: Pick<WikiTreeNode, "tags">): string[] {
  return node.tags ?? [];
}

/** Default visibility used when the backend has not reported one yet. */
export const DEFAULT_VISIBILITY: WikiVisibility = "workspace";

export interface WikiSearchResult {
  id: ID;
  workspace_id: ID;
  project_id: ID | null;
  title: string;
  icon: string | null;
  parent_id: ID | null;
  kind?: WikiNodeKind;
  updated_at: string;
  rank: number;
}

export interface CreateWikiPageInput {
  title: string;
  parent_id?: string | null;
  icon?: string;
  body?: string;
  kind?: WikiNodeKind;
  tags?: string[];
  visibility?: WikiVisibility;
}

export interface UpdateWikiPageInput {
  title?: string;
  body?: string;
  icon?: string;
  /** Empty string moves the page to the root of its wiki. */
  parent_id?: string;
  is_published?: boolean;
  kind?: WikiNodeKind;
  tags?: string[];
  visibility?: WikiVisibility;
  /** `null`/`""` moves the page into the workspace wiki; an id into that project. */
  project_id?: string | null;
}

// ----------------------------------------------------------------- sharing --

export type WikiShareSubjectType = "user" | "team";
export type WikiShareAccess = "view" | "edit";

export interface WikiShare {
  id: ID;
  page_id: ID;
  subject_type: WikiShareSubjectType;
  subject_id: ID;
  access: WikiShareAccess;
  subject_name: string;
}

export interface CreateWikiShareInput {
  subject_type: WikiShareSubjectType;
  subject_id: ID;
  access: WikiShareAccess;
}

/** Query-key factory kept local to the feature (see `features/wiki/hooks`). */
export const wikiKeys = {
  all: ["wiki"] as const,
  tree: (scope: WikiScope) =>
    ["wiki", "tree", scope.kind, scope.workspaceId, scope.projectId ?? "root"] as const,
  page: (pageId: ID) => ["wiki", "page", pageId] as const,
  search: (scope: WikiScope, q: string) =>
    ["wiki", "search", scope.kind, scope.workspaceId, scope.projectId ?? "root", q] as const,
  shares: (pageId: ID) => ["wiki", "shares", pageId] as const,
  teams: (workspaceId: ID) => ["wiki", "teams", workspaceId] as const,
} as const;

// --------------------------------------------------------------- tree/pages --

export async function listWikiTree(scope: WikiScope): Promise<WikiTreeNode[]> {
  const path =
    scope.kind === "project" && scope.projectId
      ? `/projects/${scope.projectId}/wiki/pages`
      : `/workspaces/${scope.workspaceId}/wiki/pages`;
  const res = await api.get<{ data: RawWikiSummary[] }>(path);
  return (res.data ?? []).map(toTreeNode);
}

export function getWikiPage(pageId: ID): Promise<WikiPageDetail> {
  return api.get<WikiPageDetail>(`/wiki/pages/${pageId}`);
}

export function createWikiPage(
  scope: WikiScope,
  input: CreateWikiPageInput,
): Promise<WikiPageDetail> {
  const path =
    scope.kind === "project" && scope.projectId
      ? `/projects/${scope.projectId}/wiki/pages`
      : `/workspaces/${scope.workspaceId}/wiki/pages`;
  return api.post<WikiPageDetail>(path, {
    title: input.title,
    parent_id: input.parent_id ?? null,
    icon: input.icon ?? "",
    body: input.body ?? "",
    kind: input.kind,
    tags: input.tags,
    visibility: input.visibility,
  });
}

export function updateWikiPage(
  pageId: ID,
  input: UpdateWikiPageInput,
): Promise<WikiPageDetail> {
  return api.patch<WikiPageDetail>(`/wiki/pages/${pageId}`, input);
}

export function deleteWikiPage(pageId: ID): Promise<void> {
  return api.delete<void>(`/wiki/pages/${pageId}`);
}

// ------------------------------------------------------------------- search --

export async function searchWiki(
  scope: WikiScope,
  q: string,
  signal?: AbortSignal,
): Promise<WikiSearchResult[]> {
  const query: Record<string, string> = { q };
  if (scope.kind === "project" && scope.projectId) {
    query.projectId = scope.projectId;
  } else {
    query.workspaceId = scope.workspaceId;
  }
  const res = await api.get<{ data: WikiSearchResult[] | null }>("/search/wiki", {
    query,
    signal,
  });
  return res.data ?? [];
}

// ------------------------------------------------------------------ sharing --

export async function listWikiShares(
  pageId: ID,
  signal?: AbortSignal,
): Promise<WikiShare[]> {
  const res = await api.get<{ data: WikiShare[] | null }>(
    `/wiki/pages/${pageId}/shares`,
    { signal },
  );
  return res.data ?? [];
}

export function createWikiShare(
  pageId: ID,
  input: CreateWikiShareInput,
): Promise<WikiShare> {
  return api.post<WikiShare>(`/wiki/pages/${pageId}/shares`, input);
}

export function deleteWikiShare(pageId: ID, shareId: ID): Promise<void> {
  return api.delete<void>(`/wiki/pages/${pageId}/shares/${shareId}`);
}

/** Workspace teams, used by the sharing dialog's people/teams picker. */
export async function listWorkspaceTeams(
  workspaceId: ID,
  signal?: AbortSignal,
): Promise<Team[]> {
  const res = await api.get<ListResponse<Team>>(`/workspaces/${workspaceId}/teams`, {
    signal,
  });
  return res.data ?? [];
}

// --------------------------------------------------------------- attachments --

export interface PresignInput {
  filename: string;
  mime_type: string;
  size: number;
  entity_type: "wiki_page" | "issue" | "comment";
  entity_id: string;
  project_id?: string;
  workspace_id: string;
}

export interface PresignResult {
  upload_url: string;
  object_key: string;
  file_id: string;
  headers: Record<string, string>;
}

export interface UploadedFile {
  id: ID;
  workspace_id: ID;
  project_id: ID | null;
  filename: string;
  mime_type: string;
  size_bytes: number;
  url: string;
  uploaded: boolean;
  created_at: string;
}

/** True when the API rejected an upload because object storage is not enabled. */
export function isStorageNotConfigured(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "storage_not_configured"
  );
}

export function presignUpload(input: PresignInput): Promise<PresignResult> {
  return api.post<PresignResult>("/storage/presign", input);
}

export async function completeUpload(fileId: ID): Promise<UploadedFile> {
  const res = await api.post<{ file: UploadedFile }>("/storage/complete", {
    file_id: fileId,
  });
  return res.file;
}

/**
 * Absolute URL for an API-served file. The backend returns a relative
 * `/api/v1/files/:id/download` path; images need the API origin to load.
 */
export function absoluteFileUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/")) return `${API_BASE_URL}${url}`;
  return `${API_BASE_URL}/${url}`;
}

export type { UserSummary, WikiPage, WikiPageSummary };
