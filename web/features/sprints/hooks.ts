"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { listIssues } from "@/lib/api/issues";
import type { ID, IssueSummary, Sprint } from "@/types";

import {
  addIssuesToSprint,
  completeSprint,
  createSprint,
  getSprint,
  getSprintBurndown,
  getSprintReport,
  listSprints,
  removeIssueFromSprint,
  startSprint,
  updateSprint,
  type CompleteSprintDestination,
  type CreateSprintInput,
  type StartSprintInput,
  type UpdateSprintInput,
} from "./api";

/**
 * Query keys owned by the sprints feature. The list key intentionally matches
 * `queryKeys.projects.sprints` so cross-feature invalidations stay coherent.
 */
export const sprintKeys = {
  list: (projectId: ID) => ["projects", projectId, "sprints"] as const,
  detail: (sprintId: ID) => ["sprints", sprintId] as const,
  burndown: (sprintId: ID) => ["sprints", sprintId, "burndown"] as const,
  report: (projectId: ID, sprintId: ID) =>
    ["sprints", sprintId, "report", projectId] as const,
  sprintIssues: (projectId: ID, sprintId: ID) =>
    ["sprints", sprintId, "issues", projectId] as const,
  candidates: (projectId: ID) => ["sprints", "candidates", projectId] as const,
};

const LIST_STALE_TIME = 30_000;
const DETAIL_STALE_TIME = 30_000;

/** All sprints for a project. */
export function useSprints(projectId: ID | undefined) {
  return useQuery({
    queryKey: sprintKeys.list(projectId ?? "none"),
    queryFn: ({ signal }) => listSprints(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: LIST_STALE_TIME,
  });
}

/** A single sprint by id. */
export function useSprint(sprintId: ID | undefined) {
  return useQuery({
    queryKey: sprintKeys.detail(sprintId ?? "none"),
    queryFn: ({ signal }) => getSprint(sprintId as ID, signal),
    enabled: Boolean(sprintId),
    staleTime: DETAIL_STALE_TIME,
  });
}

/** The burndown series for a sprint. */
export function useSprintBurndown(sprintId: ID | undefined) {
  return useQuery({
    queryKey: sprintKeys.burndown(sprintId ?? "none"),
    queryFn: ({ signal }) => getSprintBurndown(sprintId as ID, signal),
    enabled: Boolean(sprintId),
    staleTime: 60_000,
  });
}

/** The sprint report widgets (points, scope, distributions, burndown). */
export function useSprintReport(
  projectId: ID | undefined,
  sprintId: ID | undefined,
) {
  return useQuery({
    queryKey: sprintKeys.report(projectId ?? "none", sprintId ?? "none"),
    queryFn: ({ signal }) =>
      getSprintReport(projectId as ID, sprintId as ID, signal),
    enabled: Boolean(projectId && sprintId),
    staleTime: 60_000,
  });
}

/** Issues that currently belong to a sprint. */
export function useSprintIssues(
  projectId: ID | undefined,
  sprintId: ID | undefined,
) {
  return useQuery({
    queryKey: sprintKeys.sprintIssues(projectId ?? "none", sprintId ?? "none"),
    queryFn: async ({ signal }) =>
      (await listIssues(projectId as ID, { sprint: sprintId, limit: 200 }, signal))
        .data,
    enabled: Boolean(projectId && sprintId),
    staleTime: DETAIL_STALE_TIME,
  });
}

/** Every issue in the project, used as the planning candidate pool. */
export function useCandidateIssues(projectId: ID | undefined) {
  return useQuery({
    queryKey: sprintKeys.candidates(projectId ?? "none"),
    queryFn: async ({ signal }) =>
      (await listIssues(projectId as ID, { limit: 200 }, signal)).data,
    enabled: Boolean(projectId),
    staleTime: DETAIL_STALE_TIME,
  });
}

export function useCreateSprint(projectId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSprintInput) => createSprint(projectId, input),
    onSuccess: (sprint) => {
      queryClient.setQueryData(sprintKeys.detail(sprint.id), sprint);
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.list(projectId),
      });
    },
  });
}

/** Update name/goal/dates with an optimistic sprint-detail patch. */
export function useUpdateSprint(projectId: ID, sprintId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSprintInput) => updateSprint(sprintId, input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({
        queryKey: sprintKeys.detail(sprintId),
      });
      const previous = queryClient.getQueryData<Sprint>(
        sprintKeys.detail(sprintId),
      );
      if (previous) {
        queryClient.setQueryData<Sprint>(sprintKeys.detail(sprintId), {
          ...previous,
          ...input,
        });
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          sprintKeys.detail(sprintId),
          context.previous,
        );
      }
    },
    onSuccess: (sprint) => {
      queryClient.setQueryData(sprintKeys.detail(sprint.id), sprint);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.list(projectId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.detail(sprintId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.report(projectId, sprintId),
      });
    },
  });
}

export function useStartSprint(projectId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { sprintId: ID; input: StartSprintInput }) =>
      startSprint(variables.sprintId, variables.input),
    onSuccess: (sprint) => {
      queryClient.setQueryData(sprintKeys.detail(sprint.id), sprint);
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.list(projectId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.detail(sprint.id),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.burndown(sprint.id),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.report(projectId, sprint.id),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.sprintIssues(projectId, sprint.id),
      });
    },
  });
}

export function useCompleteSprint(projectId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: {
      sprintId: ID;
      moveUnfinishedTo: CompleteSprintDestination;
    }) => completeSprint(variables.sprintId, variables.moveUnfinishedTo),
    onSuccess: (result) => {
      const { id } = result.sprint;
      queryClient.setQueryData(sprintKeys.detail(id), result.sprint);
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.list(projectId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.detail(id),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.burndown(id),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.report(projectId, id),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.sprintIssues(projectId, id),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.candidates(projectId),
      });
      // Unfinished work may have moved into the backlog or another sprint, which
      // other features (board, backlog, issues) render from their own caches.
      void queryClient.invalidateQueries({
        queryKey: ["projects", projectId, "issues"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["projects", projectId, "board"],
      });
    },
  });
}

/**
 * Add issues to a sprint. The sprint-issues cache is patched optimistically so
 * the planning board's point total updates instantly; the sprint detail and
 * burndown refresh once the server responds.
 */
export function useAddIssuesToSprint(projectId: ID, sprintId: ID) {
  const queryClient = useQueryClient();
  const key = sprintKeys.sprintIssues(projectId, sprintId);
  return useMutation({
    mutationFn: (issues: IssueSummary[]) =>
      addIssuesToSprint(
        sprintId,
        issues.map((issue) => issue.id),
      ),
    onMutate: async (issues) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<IssueSummary[]>(key);
      queryClient.setQueryData<IssueSummary[]>(key, (current = []) => {
        const existing = new Set(current.map((issue) => issue.id));
        return [...current, ...issues.filter((issue) => !existing.has(issue.id))];
      });
      return { previous };
    },
    onError: (_error, _issues, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(key, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.detail(sprintId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.burndown(sprintId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.report(projectId, sprintId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.candidates(projectId),
      });
    },
  });
}

/** Remove a single issue from a sprint (optimistic). */
export function useRemoveIssueFromSprint(projectId: ID, sprintId: ID) {
  const queryClient = useQueryClient();
  const key = sprintKeys.sprintIssues(projectId, sprintId);
  return useMutation({
    mutationFn: (issueId: ID) => removeIssueFromSprint(sprintId, issueId),
    onMutate: async (issueId) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<IssueSummary[]>(key);
      queryClient.setQueryData<IssueSummary[]>(key, (current = []) =>
        current.filter((issue) => issue.id !== issueId),
      );
      return { previous };
    },
    onError: (_error, _issueId, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(key, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.detail(sprintId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.burndown(sprintId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.report(projectId, sprintId),
      });
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.candidates(projectId),
      });
    },
  });
}

export type { CompleteSprintDestination };
