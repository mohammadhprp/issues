import { api } from "@/lib/api/client";
import type { ID, ListResponse } from "@/types";

import type {
  CreateTeamInput,
  TeamMemberRecord,
  TeamRecord,
  UpdateTeamInput,
} from "./types";

export async function listTeams(
  workspaceId: ID,
  signal?: AbortSignal,
): Promise<TeamRecord[]> {
  const res = await api.get<ListResponse<TeamRecord>>(
    `/workspaces/${workspaceId}/teams`,
    { signal },
  );
  return res.data;
}

export function getTeam(teamId: ID, signal?: AbortSignal): Promise<TeamRecord> {
  return api.get<TeamRecord>(`/teams/${teamId}`, { signal });
}

export function createTeam(
  workspaceId: ID,
  input: CreateTeamInput,
): Promise<TeamRecord> {
  return api.post<TeamRecord>(`/workspaces/${workspaceId}/teams`, input);
}

export function updateTeam(
  teamId: ID,
  input: UpdateTeamInput,
): Promise<TeamRecord> {
  return api.patch<TeamRecord>(`/teams/${teamId}`, input);
}

/** `GET /teams/{teamId}/members` — the team roster joined with user profiles. */
export async function listTeamMembers(
  teamId: ID,
  signal?: AbortSignal,
): Promise<TeamMemberRecord[]> {
  const res = await api.get<ListResponse<TeamMemberRecord>>(
    `/teams/${teamId}/members`,
    { signal },
  );
  return res.data;
}

export function addTeamMember(
  teamId: ID,
  input: { user_id: ID; role?: string },
): Promise<TeamMemberRecord> {
  return api.post<TeamMemberRecord>(`/teams/${teamId}/members`, input);
}

export function removeTeamMember(teamId: ID, memberId: ID): Promise<void> {
  return api.delete<void>(`/teams/${teamId}/members/${memberId}`);
}
