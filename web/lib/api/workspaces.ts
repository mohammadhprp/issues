import { api } from "./client";
import type {
  ID,
  ISODateTime,
  ListResponse,
  Member,
  Workspace,
  WorkspaceRole,
} from "@/types";

export interface CreateWorkspaceInput {
  name: string;
  slug?: string;
  description?: string;
}

export interface UpdateWorkspaceInput {
  name?: string;
  description?: string;
  icon?: string;
  slug?: string;
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const res = await api.get<ListResponse<Workspace>>("/workspaces");
  return res.data;
}

export function getWorkspace(workspaceId: ID): Promise<Workspace> {
  return api.get<Workspace>(`/workspaces/${workspaceId}`);
}

export function createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
  return api.post<Workspace>("/workspaces", input);
}

export function updateWorkspace(
  workspaceId: ID,
  input: UpdateWorkspaceInput,
): Promise<Workspace> {
  return api.patch<Workspace>(`/workspaces/${workspaceId}`, input);
}

/** `DELETE /workspaces/{workspaceId}` — owner only; removes all workspace data. */
export function deleteWorkspace(workspaceId: ID): Promise<void> {
  return api.delete<void>(`/workspaces/${workspaceId}`);
}

export async function listMembers(workspaceId: ID): Promise<Member[]> {
  const res = await api.get<ListResponse<Member>>(
    `/workspaces/${workspaceId}/members`,
  );
  return res.data;
}

export interface InviteMemberInput {
  email: string;
  role: WorkspaceRole;
}

export function inviteMember(
  workspaceId: ID,
  input: InviteMemberInput,
): Promise<Member> {
  return api.post<Member>(`/workspaces/${workspaceId}/members/invite`, input);
}

export function updateMemberRole(
  workspaceId: ID,
  memberId: ID,
  role: WorkspaceRole,
): Promise<{ data: Member[] }> {
  return api.patch<{ data: Member[] }>(
    `/workspaces/${workspaceId}/members/${memberId}`,
    { role },
  );
}

export function removeMember(workspaceId: ID, memberId: ID): Promise<void> {
  return api.delete<void>(`/workspaces/${workspaceId}/members/${memberId}`);
}

/**
 * A pending email invitation. Users who already have an account are added as
 * active members immediately; everyone else lands here until they accept.
 */
export interface WorkspaceInvite {
  id: ID;
  workspace_id: ID;
  email: string;
  role: WorkspaceRole;
  invited_by: ID | null;
  expires_at: ISODateTime;
  created_at: ISODateTime;
  status: "pending";
}

/** `GET /workspaces/{workspaceId}/invites` — pending, unexpired only. */
export async function listWorkspaceInvites(
  workspaceId: ID,
  signal?: AbortSignal,
): Promise<WorkspaceInvite[]> {
  const res = await api.get<ListResponse<WorkspaceInvite>>(
    `/workspaces/${workspaceId}/invites`,
    { signal },
  );
  return res.data;
}

/** `DELETE /workspaces/{workspaceId}/invites/{inviteId}` — 204. */
export function revokeWorkspaceInvite(
  workspaceId: ID,
  inviteId: ID,
): Promise<void> {
  return api.delete<void>(`/workspaces/${workspaceId}/invites/${inviteId}`);
}
