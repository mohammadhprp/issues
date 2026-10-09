"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { ID } from "@/types";

import {
  addTeamMember,
  createTeam,
  getTeam,
  listTeamMembers,
  listTeams,
  removeTeamMember,
  updateTeam,
} from "../api";
import type {
  CreateTeamInput,
  TeamMemberRecord,
  TeamRecord,
  UpdateTeamInput,
} from "../types";

export const teamKeys = {
  list: (workspaceId: ID) => ["workspaces", workspaceId, "teams"] as const,
  detail: (teamId: ID) => ["teams", teamId] as const,
  members: (teamId: ID) => ["teams", teamId, "members"] as const,
};

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function useTeams(workspaceId: ID) {
  return useQuery<TeamRecord[]>({
    queryKey: teamKeys.list(workspaceId),
    queryFn: ({ signal }) => listTeams(workspaceId, signal),
    staleTime: 60_000,
  });
}

export function useTeam(teamId: ID | null | undefined) {
  return useQuery<TeamRecord>({
    queryKey: teamKeys.detail(teamId ?? "none"),
    queryFn: ({ signal }) => getTeam(teamId as ID, signal),
    enabled: Boolean(teamId),
    staleTime: 60_000,
  });
}

export function useTeamMembers(teamId: ID | null | undefined) {
  return useQuery<TeamMemberRecord[]>({
    queryKey: teamKeys.members(teamId ?? "none"),
    queryFn: ({ signal }) => listTeamMembers(teamId as ID, signal),
    enabled: Boolean(teamId),
    staleTime: 30_000,
  });
}

export function useCreateTeam(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTeamInput) => createTeam(workspaceId, input),
    onSuccess: (team) => {
      toast.success(`Team “${team.name}” created`);
      void queryClient.invalidateQueries({ queryKey: teamKeys.list(workspaceId) });
    },
    onError: (error) => {
      toast.error(message(error, "Could not create the team."));
    },
  });
}

export function useUpdateTeam(teamId: ID, workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateTeamInput) => updateTeam(teamId, input),
    onSuccess: (team) => {
      queryClient.setQueryData(teamKeys.detail(teamId), team);
      toast.success("Team updated");
      void queryClient.invalidateQueries({ queryKey: teamKeys.list(workspaceId) });
    },
    onError: (error) => {
      toast.error(message(error, "Could not save the team."));
    },
  });
}

export function useAddTeamMember(teamId: ID, workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { user_id: ID; role?: string }) =>
      addTeamMember(teamId, input),
    onSuccess: (member: TeamMemberRecord) => {
      toast.success(`${member.name} added to the team`);
      void queryClient.invalidateQueries({ queryKey: teamKeys.detail(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamKeys.members(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamKeys.list(workspaceId) });
    },
    onError: (error) => {
      toast.error(message(error, "Could not add the member."));
    },
  });
}

export function useRemoveTeamMember(teamId: ID, workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: ID) => removeTeamMember(teamId, memberId),
    onSuccess: () => {
      toast.success("Member removed from the team");
      void queryClient.invalidateQueries({ queryKey: teamKeys.detail(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamKeys.members(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamKeys.list(workspaceId) });
    },
    onError: (error) => {
      toast.error(message(error, "Could not remove the member."));
    },
  });
}
