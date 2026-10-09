"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import {
  addProjectMember as addProjectMemberRequest,
  createLabel as createLabelRequest,
  createProject as createProjectRequest,
  createStatus as createStatusRequest,
  deleteProject as deleteProjectRequest,
  reorderStatuses as reorderStatusesRequest,
  updateProject as updateProjectRequest,
  updateStatus as updateStatusRequest,
  type CreateProjectInput,
  type CreateStatusInput,
  type UpdateProjectInput,
} from "@/lib/api/projects";
import { queryKeys } from "@/lib/query/keys";
import type { ID, Label, Member, Project, ProjectStatus } from "@/types";

import {
  getProjectEpics,
  getProjectOverview,
  listProjectMembers,
  listProjectSprints,
  removeProjectMember,
} from "../api";
import type { EpicsReport, ProjectOverview } from "../types";

export const projectKeys = {
  members: (projectId: ID) => queryKeys.projects.members(projectId),
  overview: (projectId: ID) => ["projects", projectId, "report", "overview"] as const,
  epics: (projectId: ID) => ["projects", projectId, "report", "epics"] as const,
  sprints: (projectId: ID) => queryKeys.projects.sprints(projectId),
};

const STALE = 60_000;

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

// ------------------------------------------------------------------- reads --

export function useProjectMembers(projectId: ID | null | undefined) {
  return useQuery({
    queryKey: projectKeys.members(projectId ?? "none"),
    queryFn: ({ signal }) => listProjectMembers(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: STALE,
  });
}

export function useProjectOverview(projectId: ID | null | undefined) {
  return useQuery<ProjectOverview>({
    queryKey: projectKeys.overview(projectId ?? "none"),
    queryFn: ({ signal }) => getProjectOverview(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: STALE,
  });
}

export function useProjectEpics(projectId: ID | null | undefined) {
  return useQuery<EpicsReport>({
    queryKey: projectKeys.epics(projectId ?? "none"),
    queryFn: ({ signal }) => getProjectEpics(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: STALE,
  });
}

export function useProjectSprints(projectId: ID | null | undefined) {
  return useQuery({
    queryKey: projectKeys.sprints(projectId ?? "none"),
    queryFn: ({ signal }) => listProjectSprints(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: STALE,
  });
}

// --------------------------------------------------------------- mutations --

export function useCreateProject(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) =>
      createProjectRequest(workspaceId, input),
    onSuccess: (project) => {
      toast.success(`Created ${project.key}`);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.projects(workspaceId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not create the project."));
    },
  });
}

export function useUpdateProject(projectId: ID, workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProjectInput) => updateProjectRequest(projectId, input),
    onMutate: async (input) => {
      const key = queryKeys.workspaces.projects(workspaceId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Project[]>(key);
      if (previous) {
        queryClient.setQueryData<Project[]>(key, (items) =>
          (items ?? []).map((item) =>
            item.id === projectId ? { ...item, ...input } : item,
          ),
        );
      }
      return { previous };
    },
    onError: (error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.workspaces.projects(workspaceId),
          context.previous,
        );
      }
      toast.error(message(error, "Could not save the project."));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.projects(workspaceId),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(projectId) });
    },
  });
}

export function useDeleteProject(projectId: ID, workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteProjectRequest(projectId),
    onSuccess: () => {
      toast.success("Project deleted");
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.projects(workspaceId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not delete the project."));
    },
  });
}

export function useCreateStatus(projectId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateStatusInput) => createStatusRequest(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.statuses(projectId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not create the status."));
    },
  });
}

export function useUpdateStatus(projectId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      statusId,
      input,
    }: {
      statusId: ID;
      input: Parameters<typeof updateStatusRequest>[2];
    }) => updateStatusRequest(projectId, statusId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.statuses(projectId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not update the status."));
    },
  });
}

/**
 * Atomically reorder a project's workflow statuses. Applies the new order to
 * the cache immediately (so the list never flicks back), reconciles with the
 * server response, and rolls back on failure.
 */
export function useReorderStatuses(projectId: ID) {
  const queryClient = useQueryClient();
  const key = queryKeys.projects.statuses(projectId);

  return useMutation({
    mutationFn: (statusIds: ID[]) => reorderStatusesRequest(projectId, statusIds),
    onMutate: async (statusIds) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ProjectStatus[]>(key);
      if (previous) {
        const byId = new Map(previous.map((status) => [status.id, status]));
        const reordered = statusIds
          .map((id, index) => {
            const status = byId.get(id);
            return status ? { ...status, position: index } : null;
          })
          .filter((status): status is ProjectStatus => status !== null);
        queryClient.setQueryData<ProjectStatus[]>(key, reordered);
      }
      return { previous };
    },
    onSuccess: (statuses) => {
      queryClient.setQueryData<ProjectStatus[]>(key, statuses);
    },
    onError: (error, _statusIds, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
      toast.error(message(error, "Could not reorder the statuses."));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

export function useCreateLabel(projectId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; color?: string; description?: string }) =>
      createLabelRequest(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.labels(projectId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not create the label."));
    },
  });
}

export function useAddProjectMember(projectId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { user_id: ID; role: string }) =>
      addProjectMemberRequest(projectId, input),
    onSuccess: (member: Member) => {
      toast.success(`${member.name} added to the project`);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.members(projectId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not add the member."));
    },
  });
}

export function useRemoveProjectMember(projectId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: ID) => removeProjectMember(projectId, memberId),
    onMutate: async (memberId) => {
      const key = queryKeys.projects.members(projectId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Member[]>(key);
      if (previous) {
        queryClient.setQueryData<Member[]>(key, (items) =>
          (items ?? []).filter((item) => item.id !== memberId),
        );
      }
      return { previous };
    },
    onError: (error, _memberId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.projects.members(projectId), context.previous);
      }
      toast.error(message(error, "Could not remove the member."));
    },
    onSuccess: () => {
      toast.success("Member removed");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.members(projectId),
      });
    },
  });
}

export type { Label, ProjectStatus };
