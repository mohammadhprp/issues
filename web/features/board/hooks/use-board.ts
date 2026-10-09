"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import {
  invalidateSprintList,
  sprintKeys,
} from "@/features/sprints/lib/keys";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import type { Board, ID, IssueSummary, Sprint } from "@/types";

import {
  getBoard,
  listProjectSprints,
  setIssuePosition,
  updateIssue,
  type UpdateIssueInput,
} from "../api";
import {
  applyBoardMove,
  patchIssueEverywhere,
  relocateBoardIssue,
  restoreIssueCaches,
  snapshotIssueCaches,
  type IssuePatch,
} from "../lib/cache";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

/** Full board (statuses + issues grouped by status) for a project. */
export function useBoard(projectId: ID | undefined) {
  return useQuery({
    queryKey: queryKeys.projects.board(projectId ?? "none"),
    queryFn: ({ signal }) => getBoard(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: 15_000,
  });
}

export function useProjectSprints(projectId: ID | undefined) {
  return useQuery({
    queryKey: queryKeys.projects.sprints(projectId ?? "none"),
    queryFn: ({ signal }) => listProjectSprints(projectId as ID, signal),
    enabled: Boolean(projectId),
    staleTime: 60_000,
    retry: false,
  });
}

export interface MoveIssueVariables {
  issueId: string;
  statusId: ID;
  beforeId: string | null;
  afterId: string | null;
}

/**
 * Persist a drag result via `PATCH /issues/{id}/position` with optimistic
 * cache updates and rollback on failure (spec §10, §37).
 */
export function useMoveIssue(projectId: ID | undefined) {
  const queryClient = useQueryClient();
  const boardKey = queryKeys.projects.board(projectId ?? "none");

  return useMutation({
    mutationFn: (variables: MoveIssueVariables) =>
      setIssuePosition(variables.issueId, {
        status_id: variables.statusId,
        before_id: variables.beforeId,
        after_id: variables.afterId,
      }),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: boardKey });
      const snapshot = projectId ? snapshotIssueCaches(queryClient, projectId) : [];
      queryClient.setQueryData<Board>(boardKey, (board) =>
        applyBoardMove(
          board,
          variables.issueId,
          variables.statusId,
          variables.beforeId,
          variables.afterId,
        ),
      );
      return { snapshot };
    },
    onError: (error, _variables, context) => {
      if (context) restoreIssueCaches(queryClient, context.snapshot);
      toast.error("Couldn't move issue", { description: errorMessage(error) });
    },
    onSuccess: (issue) => {
      if (projectId && issue?.id) patchIssueEverywhere(queryClient, projectId, issue.id, issue);
      // Keep the issue preview drawer (keyed by issue key) in sync.
      void queryClient.invalidateQueries({
        queryKey: ["issues"],
        predicate: (query) => query.queryKey.length === 2,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: boardKey });
    },
  });
}

export interface QuickUpdateVariables {
  issueId: string;
  /** Server payload (status_id, assignee_id, labels, priority, sprint_id, …). */
  body: UpdateIssueInput;
  /** Optimistic summary fields to show immediately. */
  optimistic: IssuePatch;
}

/** Quick metadata edits from a card/row with optimistic update + rollback. */
export function useQuickUpdateIssue(projectId: ID | undefined) {
  const queryClient = useQueryClient();
  const boardKey = queryKeys.projects.board(projectId ?? "none");
  const issuesKey = ["projects", projectId ?? "none", "issues"] as const;

  return useMutation({
    mutationFn: (variables: QuickUpdateVariables) =>
      updateIssue(variables.issueId, variables.body),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: boardKey });
      await queryClient.cancelQueries({ queryKey: issuesKey });
      const snapshot = projectId ? snapshotIssueCaches(queryClient, projectId) : [];
      if (projectId) {
        const patch = variables.optimistic;
        if (patch.status) {
          // A status change relocates the card between board columns.
          const { status } = patch;
          const rest: IssuePatch = { ...patch };
          delete rest.status;
          queryClient.setQueryData<Board>(boardKey, (board) =>
            relocateBoardIssue(board, variables.issueId, status),
          );
          patchIssueEverywhere(queryClient, projectId, variables.issueId, rest);
        } else {
          patchIssueEverywhere(queryClient, projectId, variables.issueId, patch);
        }
      }
      return { snapshot };
    },
    onError: (error, _variables, context) => {
      if (context) restoreIssueCaches(queryClient, context.snapshot);
      toast.error("Couldn't update issue", { description: errorMessage(error) });
    },
    onSuccess: (issue, variables) => {
      if (projectId && issue?.id) patchIssueEverywhere(queryClient, projectId, issue.id, issue);
      // Keep the issue preview drawer (keyed by issue key) in sync.
      void queryClient.invalidateQueries({
        queryKey: ["issues"],
        predicate: (query) => query.queryKey.length === 2,
      });
      // Sprint quick-edits change the report; the previous sprint is unknown
      // here, so refresh every sprint scope.
      if (variables.body.sprint_id !== undefined) {
        void queryClient.invalidateQueries({ queryKey: sprintKeys.all });
        invalidateSprintList(queryClient, projectId);
      }
    },
  });
}

/** Lookup map of sprint id → sprint, for board card labels. */
export function sprintIndex(sprints: Sprint[] | undefined): Map<string, Sprint> {
  const map = new Map<string, Sprint>();
  for (const sprint of sprints ?? []) map.set(sprint.id, sprint);
  return map;
}

export type { IssueSummary };
