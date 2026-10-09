"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import type { ID, IssueSummary, Paginated, Sprint } from "@/types";

import {
  addIssuesToSprint,
  bulkUpdateIssues,
  createIssue,
  listIssues,
  listSprints,
  type BulkOperation,
  type CreateIssueInput,
} from "../api";
import {
  patchIssueEverywhere,
  removeIssueEverywhere,
  restoreIssueCaches,
  snapshotIssueCaches,
  type IssuePatch,
} from "@/features/board/lib/cache";
import {
  invalidateSprintList,
  invalidateSprintScope,
  sprintKeys,
} from "@/features/sprints/lib/keys";

export { useQuickUpdateIssue } from "@/features/board/hooks/use-board";

const BACKLOG_LIMIT = 200;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

/** Every issue in the project (backlog + sprint work), sorted server-side. */
export function useBacklogIssues(projectId: ID | undefined, sort: string) {
  return useQuery({
    queryKey: queryKeys.projects.issues(projectId ?? "none", {
      limit: BACKLOG_LIMIT,
      sort,
    }),
    queryFn: ({ signal }) =>
      listIssues(
        projectId as ID,
        { limit: BACKLOG_LIMIT, sort },
        signal,
      ) as Promise<Paginated<IssueSummary>>,
    enabled: Boolean(projectId),
    staleTime: 15_000,
  });
}

export function useBacklogSprints(projectId: ID | undefined) {
  return useQuery({
    queryKey: queryKeys.projects.sprints(projectId ?? "none"),
    queryFn: ({ signal }) => listSprints(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: 60_000,
    retry: false,
  });
}

export interface BulkActionVariables {
  issueIds: ID[];
  op: BulkOperation;
  value: unknown;
  /** Patch applied optimistically to every selected issue (non-delete ops). */
  optimistic?: IssuePatch;
  /** Delete/archive the selected issues. */
  remove?: boolean;
  successMessage?: string;
}

/** Bulk status/priority/assign/label/sprint/delete with optimistic updates. */
export function useBulkAction(projectId: ID | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: BulkActionVariables) =>
      bulkUpdateIssues(variables.issueIds, variables.op, variables.value),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({
        queryKey: ["projects", projectId ?? "none", "issues"],
      });
      const snapshot = projectId ? snapshotIssueCaches(queryClient, projectId) : [];
      if (projectId) {
        for (const issueId of variables.issueIds) {
          if (variables.remove) {
            removeIssueEverywhere(queryClient, projectId, issueId);
          } else if (variables.optimistic) {
            patchIssueEverywhere(queryClient, projectId, issueId, variables.optimistic);
          }
        }
      }
      return { snapshot };
    },
    onError: (error, _variables, context) => {
      if (context) restoreIssueCaches(queryClient, context.snapshot);
      toast.error("Bulk update failed", { description: errorMessage(error) });
    },
    onSuccess: (result, variables) => {
      toast.success(
        variables.successMessage ??
          `${result.updated} issue${result.updated === 1 ? "" : "s"} updated`,
      );
    },
    onSettled: (_result, _error, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["projects", projectId ?? "none", "issues"],
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.board(projectId ?? "none"),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.sprints(projectId ?? "none"),
      });
      // Sprint membership (or deletion) can change any sprint's report.
      if (variables.op === "sprint") {
        void queryClient.invalidateQueries({ queryKey: sprintKeys.all });
      }
    },
  });
}

export interface MoveToSprintVariables {
  sprintId: ID;
  issueIds: ID[];
}

/** Drag issues into a sprint via `POST /sprints/{id}/issues` (spec §9, §56B). */
export function useMoveIssuesToSprint(projectId: ID | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: MoveToSprintVariables) =>
      addIssuesToSprint(variables.sprintId, variables.issueIds),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({
        queryKey: ["projects", projectId ?? "none", "issues"],
      });
      const snapshot = projectId ? snapshotIssueCaches(queryClient, projectId) : [];
      if (projectId) {
        for (const issueId of variables.issueIds) {
          patchIssueEverywhere(queryClient, projectId, issueId, {
            sprint_id: variables.sprintId,
          });
        }
      }
      return { snapshot };
    },
    onError: (error, _variables, context) => {
      if (context) restoreIssueCaches(queryClient, context.snapshot);
      toast.error("Couldn't move to sprint", { description: errorMessage(error) });
    },
    onSuccess: (_sprint: Sprint, variables) => {
      toast.success(
        `${variables.issueIds.length} issue${
          variables.issueIds.length === 1 ? "" : "s"
        } moved to sprint`,
      );
    },
    onSettled: (_sprint, _error, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.sprints(projectId ?? "none"),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.board(projectId ?? "none"),
      });
      // The destination sprint's report and planning pool gained issues.
      invalidateSprintScope(queryClient, variables.sprintId);
      void queryClient.invalidateQueries({
        queryKey: sprintKeys.candidates(projectId ?? "none"),
      });
    },
  });
}

/** Inline quick-create from the backlog (spec §9). */
export function useQuickCreateIssue(projectId: ID | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateIssueInput) => createIssue(projectId as ID, input),
    onSuccess: (issue) => {
      toast.success(`${issue.key} created`);
      // Inline create under a sprint group changes that sprint's report (scope added).
      if (issue.sprint_id) {
        invalidateSprintScope(queryClient, issue.sprint_id);
        invalidateSprintList(queryClient, projectId);
      }
    },
    onError: (error) => {
      toast.error("Couldn't create issue", { description: errorMessage(error) });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: ["projects", projectId ?? "none", "issues"],
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.board(projectId ?? "none"),
      });
    },
  });
}
