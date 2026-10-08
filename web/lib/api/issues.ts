import { api } from "./client";
import type {
  ActivityEvent,
  Board,
  ID,
  Issue,
  IssueComment,
  IssueSummary,
  IssueType,
  ListResponse,
  Paginated,
  Priority,
  CodeLink,
} from "@/types";

export interface IssueListFilters {
  status?: string;
  priority?: Priority | "";
  assignee?: string;
  reporter?: string;
  type?: IssueType | "";
  sprint?: string;
  epic?: string;
  label?: string;
  due?: string;
  q?: string;
  sort?: string;
  limit?: number;
  cursor?: string;
}

export function listIssues(
  projectId: ID,
  filters: IssueListFilters = {},
  signal?: AbortSignal,
): Promise<Paginated<IssueSummary>> {
  return api.get<Paginated<IssueSummary>>(`/projects/${projectId}/issues`, {
    query: { ...filters },
    signal,
  });
}

/** `issueId` may be a UUID or an issue key such as `ENG-123`. */
export function getIssue(issueIdOrKey: string, signal?: AbortSignal): Promise<Issue> {
  return api.get<Issue>(`/issues/${encodeURIComponent(issueIdOrKey)}`, { signal });
}

export interface CreateIssueInput {
  title: string;
  description?: string;
  type: IssueType;
  status_id: string;
  priority: Priority;
  assignee_id?: string | null;
  reporter_id?: string | null;
  sprint_id?: string | null;
  epic_id?: string | null;
  parent_id?: string | null;
  story_points?: number | null;
  estimate?: number | null;
  start_date?: string | null;
  due_date?: string | null;
  environment?: string | null;
  labels?: string[];
}

export function createIssue(
  projectId: ID,
  input: CreateIssueInput,
): Promise<Issue> {
  return api.post<Issue>(`/projects/${projectId}/issues`, input);
}

export type UpdateIssueInput = Partial<CreateIssueInput>;

export function updateIssue(issueId: ID, input: UpdateIssueInput): Promise<Issue> {
  return api.patch<Issue>(`/issues/${issueId}`, input);
}

export function deleteIssue(issueId: ID): Promise<void> {
  return api.delete<void>(`/issues/${issueId}`);
}

export function getBoard(projectId: ID, signal?: AbortSignal): Promise<Board> {
  return api.get<Board>(`/projects/${projectId}/board`, { signal });
}

export function setIssueStatus(issueId: ID, statusId: ID): Promise<IssueSummary> {
  return api.patch<IssueSummary>(`/issues/${issueId}/status`, { status_id: statusId });
}

export interface SetIssuePositionInput {
  status_id: ID;
  before_id?: string | null;
  after_id?: string | null;
}

export function setIssuePosition(
  issueId: ID,
  input: SetIssuePositionInput,
): Promise<IssueSummary> {
  return api.patch<IssueSummary>(`/issues/${issueId}/position`, input);
}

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

export async function listActivity(
  issueId: ID,
  limit = 100,
): Promise<ActivityEvent[]> {
  const res = await api.get<ListResponse<ActivityEvent>>(`/issues/${issueId}/activity`, {
    query: { limit },
  });
  return res.data;
}

export async function listCodeLinks(issueId: ID): Promise<CodeLink[]> {
  const res = await api.get<ListResponse<CodeLink>>(`/issues/${issueId}/code-links`);
  return res.data;
}

export type BulkOperation = "status" | "priority" | "assign" | "label" | "sprint" | "delete";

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
