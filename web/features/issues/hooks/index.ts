"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { toast } from "@/components/ui/toast";
import {
  invalidateSprintList,
  invalidateSprintScope,
  sprintKeys,
} from "@/features/sprints/lib/keys";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import type {
  CodeLink,
  ID,
  Issue,
  IssueComment,
  IssueSummary,
  Paginated,
  Sprint,
} from "@/types";

import * as issuesApi from "../api";
import type { IssueActivityEntry, IssueFilterState, StorageAvailability } from "../types";

// -------------------------------------------------------------------- keys --

export const issueKeys = {
  list: (projectId: string, filters: IssueFilterState) =>
    ["projects", projectId, "issues", "list", filters] as const,
  listPrefix: (projectId: string) =>
    ["projects", projectId, "issues", "list"] as const,
  all: (projectId: string) => ["projects", projectId, "issues", "all"] as const,
  sprints: (projectId: string) => queryKeys.projects.sprints(projectId),
  storage: (issueId: string) => ["issues", issueId, "storage"] as const,
};

// ---------------------------------------------------------------- helpers ---

function toSummary(issue: Issue): IssueSummary {
  return {
    id: issue.id,
    key: issue.key,
    number: issue.number,
    project_id: issue.project_id,
    title: issue.title,
    type: issue.type,
    status: issue.status,
    priority: issue.priority,
    assignee: issue.assignee,
    reporter: issue.reporter,
    sprint_id: issue.sprint_id,
    epic_id: issue.epic_id,
    parent_id: issue.parent_id,
    story_points: issue.story_points,
    due_date: issue.due_date,
    labels: issue.labels,
    subtask_total: issue.subtask_total,
    subtask_done: issue.subtask_done,
    code_links_count: issue.code_links_count,
    completed_at: issue.completed_at,
    created_at: issue.created_at,
    updated_at: issue.updated_at,
  };
}

function patchPage(
  page: unknown,
  transform: (items: IssueSummary[]) => IssueSummary[],
): unknown {
  if (!page || typeof page !== "object") return page;
  const p = page as Partial<Paginated<IssueSummary>>;
  if (!Array.isArray(p.data)) return page;
  return { ...p, data: transform(p.data) };
}

function patchListData(
  old: unknown,
  transform: (items: IssueSummary[]) => IssueSummary[],
): unknown {
  if (!old || typeof old !== "object") return old;
  const obj = old as { pages?: unknown };
  if (Array.isArray(obj.pages)) {
    return { ...obj, pages: obj.pages.map((page) => patchPage(page, transform)) };
  }
  return patchPage(old, transform);
}

function patchIssueInLists(
  qc: QueryClient,
  projectId: ID,
  issueId: ID,
  patch: Partial<IssueSummary>,
): void {
  qc.setQueriesData(
    { queryKey: issueKeys.listPrefix(projectId) },
    (old: unknown) =>
      patchListData(old, (items) =>
        items.map((item) => (item.id === issueId ? { ...item, ...patch } : item)),
      ),
  );
}

function removeIssueFromLists(qc: QueryClient, projectId: ID, issueId: ID): void {
  qc.setQueriesData(
    { queryKey: issueKeys.listPrefix(projectId) },
    (old: unknown) =>
      patchListData(old, (items) => items.filter((item) => item.id !== issueId)),
  );
}

function prependIssueToList(qc: QueryClient, projectId: ID, issue: Issue): void {
  const summary = toSummary(issue);
  qc.setQueriesData(
    { queryKey: issueKeys.listPrefix(projectId) },
    (old: unknown) =>
      patchListData(old, (items) =>
        items.some((item) => item.id === issue.id) ? items : [summary, ...items],
      ),
  );
}

// ----------------------------------------------------------------- queries --

export function useIssueList(
  projectId: ID | null | undefined,
  filters: IssueFilterState,
  options?: { enabled?: boolean },
) {
  const key = projectId ?? "none";
  return useInfiniteQuery({
    queryKey: issueKeys.list(key, filters),
    queryFn: ({ pageParam, signal }) =>
      issuesApi.listIssues(
        projectId as ID,
        { ...filters, cursor: pageParam, limit: 50 },
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(projectId) && (options?.enabled ?? true),
    staleTime: 15_000,
  });
}

export function useIssue(ref: ID | null | undefined) {
  return useQuery({
    queryKey: queryKeys.issues.detail(ref ?? "none"),
    queryFn: ({ signal }) => issuesApi.getIssue(ref as ID, signal),
    enabled: Boolean(ref),
    staleTime: 15_000,
  });
}

export function useIssueComments(issueId: ID | null | undefined) {
  return useQuery({
    queryKey: queryKeys.issues.comments(issueId ?? "none"),
    queryFn: () => issuesApi.listComments(issueId as ID),
    enabled: Boolean(issueId),
    staleTime: 15_000,
  });
}

export function useIssueActivity(issueId: ID | null | undefined) {
  return useQuery({
    queryKey: queryKeys.issues.activity(issueId ?? "none"),
    queryFn: () => issuesApi.listActivity(issueId as ID),
    enabled: Boolean(issueId),
    staleTime: 15_000,
  });
}

export function useIssueCodeLinks(issueId: ID | null | undefined) {
  return useQuery({
    queryKey: queryKeys.issues.codeLinks(issueId ?? "none"),
    queryFn: () => issuesApi.listCodeLinks(issueId as ID),
    enabled: Boolean(issueId),
    staleTime: 30_000,
  });
}

export function useProjectSprints(projectId: ID | null | undefined) {
  return useQuery({
    queryKey: issueKeys.sprints(projectId ?? "none"),
    queryFn: () => issuesApi.listSprints(projectId as ID),
    enabled: Boolean(projectId),
    staleTime: 5 * 60_000,
  });
}

/**
 * The full (capped) issue set for a project, used to derive epic options and
 * subtasks. The API has no parent filter, so subtasks are resolved client-side.
 */
export function useProjectIssues(projectId: ID | null | undefined) {
  return useQuery({
    queryKey: issueKeys.all(projectId ?? "none"),
    queryFn: ({ signal }) => issuesApi.listIssues(projectId as ID, { limit: 200 }, signal),
    enabled: Boolean(projectId),
    staleTime: 60_000,
  });
}

export function useStorageAvailability(
  issueId: ID | null | undefined,
  context: { projectId: ID; workspaceId: ID } | null,
) {
  return useQuery<StorageAvailability>({
    queryKey: issueKeys.storage(issueId ?? "none"),
    queryFn: () =>
      issuesApi.probeStorage({
        entityId: issueId as ID,
        projectId: context?.projectId as ID,
        workspaceId: context?.workspaceId as ID,
      }),
    enabled: Boolean(issueId && context?.projectId && context?.workspaceId),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

// --------------------------------------------------------------- mutations ---

export function useCreateIssue(projectId: ID | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: issuesApi.CreateIssueInput) =>
      issuesApi.createIssue(projectId as ID, input),
    onSuccess: (issue) => {
      if (projectId) {
        prependIssueToList(qc, projectId, issue);
        void qc.invalidateQueries({ queryKey: issueKeys.listPrefix(projectId) });
        void qc.invalidateQueries({ queryKey: issueKeys.all(projectId) });
      }
      // Creating into a sprint changes that sprint's report (scope added) and counters.
      if (issue.sprint_id) {
        invalidateSprintScope(qc, issue.sprint_id);
        invalidateSprintList(qc, projectId);
      }
      qc.setQueryData(queryKeys.issues.detail(issue.id), issue);
      qc.setQueryData(queryKeys.issues.detail(issue.key), issue);
    },
  });
}

export interface UpdateIssueVars {
  issueId: ID;
  projectId?: ID;
  input: issuesApi.UpdateIssueInput;
  /** Optimistic detail-only fields (e.g. the resolved status object). */
  optimistic?: Partial<Issue>;
  /** Optimistic list-summary fields (e.g. resolved status/labels). */
  optimisticSummary?: Partial<IssueSummary>;
}

export function useUpdateIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ issueId, input }: UpdateIssueVars) =>
      issuesApi.updateIssue(issueId, input),
    onMutate: async ({ issueId, projectId, input, optimistic, optimisticSummary }) => {
      await qc.cancelQueries({ queryKey: queryKeys.issues.detail(issueId) });
      const previous = qc.getQueryData<Issue>(queryKeys.issues.detail(issueId));
      if (previous) {
        qc.setQueryData<Issue>(queryKeys.issues.detail(issueId), {
          ...previous,
          ...(input as Partial<Issue>),
          ...optimistic,
        });
      }
      if (projectId) {
        patchIssueInLists(qc, projectId, issueId, {
          ...(input as Partial<IssueSummary>),
          ...optimisticSummary,
        });
      }
      return {
        previous,
        projectId,
        previousSprintId: previous?.sprint_id ?? null,
      };
    },
    onError: (error, vars, context) => {
      if (context?.previous) {
        qc.setQueryData(queryKeys.issues.detail(vars.issueId), context.previous);
      }
      if (context?.projectId) {
        void qc.invalidateQueries({ queryKey: issueKeys.listPrefix(context.projectId) });
      }
      toast.error(
        error instanceof ApiError ? error.message : "Could not save the change.",
      );
    },
    onSuccess: (issue) => {
      qc.setQueryData(queryKeys.issues.detail(issue.id), issue);
      qc.setQueryData(queryKeys.issues.detail(issue.key), issue);
    },
    onSettled: (issue, _error, vars, context) => {
      void qc.invalidateQueries({ queryKey: queryKeys.issues.detail(vars.issueId) });
      if (issue) {
        void qc.invalidateQueries({ queryKey: queryKeys.issues.detail(issue.key) });
      }
      if (context?.projectId) {
        void qc.invalidateQueries({ queryKey: issueKeys.listPrefix(context.projectId) });
        void qc.invalidateQueries({ queryKey: issueKeys.all(context.projectId) });
      }
      if (issue?.id) {
        void qc.invalidateQueries({ queryKey: queryKeys.issues.activity(issue.id) });
      }
      // Moving an issue between sprints changes both sprints' reports.
      if (vars.input.sprint_id !== undefined) {
        invalidateSprintScope(qc, context?.previousSprintId);
        invalidateSprintScope(qc, issue ? issue.sprint_id : vars.input.sprint_id);
        invalidateSprintList(qc, context?.projectId);
      }
    },
  });
}

export function useDeleteIssue(projectId: ID | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (issueId: ID) => issuesApi.deleteIssue(issueId),
    onMutate: async (issueId) => {
      const previousDetail = projectId
        ? qc.getQueryData<Issue>(queryKeys.issues.detail(issueId))
        : undefined;
      if (projectId) {
        removeIssueFromLists(qc, projectId, issueId);
      }
      return { previousDetail };
    },
    onError: (error, _issueId, context) => {
      if (projectId && context?.previousDetail) {
        prependIssueToList(qc, projectId, context.previousDetail);
      }
      toast.error(
        error instanceof ApiError ? error.message : "Could not delete the issue.",
      );
    },
    onSettled: () => {
      if (projectId) {
        void qc.invalidateQueries({ queryKey: issueKeys.listPrefix(projectId) });
        void qc.invalidateQueries({ queryKey: issueKeys.all(projectId) });
      }
    },
  });
}

export interface BulkVars {
  issueIds: ID[];
  op: issuesApi.BulkOperation;
  value?: unknown;
  patch?: Partial<IssueSummary>;
}

export function useBulkIssues(projectId: ID | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ issueIds, op, value }: BulkVars) =>
      issuesApi.bulkUpdateIssues(issueIds, op, value),
    onMutate: ({ issueIds, op, patch }) => {
      if (!projectId) return {};
      if (op === "delete") {
        for (const id of issueIds) removeIssueFromLists(qc, projectId, id);
      } else if (patch) {
        for (const id of issueIds) patchIssueInLists(qc, projectId, id, patch);
      }
      return {};
    },
    onError: (error) => {
      if (projectId) {
        void qc.invalidateQueries({ queryKey: issueKeys.listPrefix(projectId) });
      }
      toast.error(
        error instanceof ApiError ? error.message : "Bulk update failed.",
      );
    },
    onSuccess: (result) => {
      toast.success(`Updated ${result.updated} issue${result.updated === 1 ? "" : "s"}.`);
    },
    onSettled: (_result, _error, vars) => {
      if (projectId) {
        void qc.invalidateQueries({ queryKey: issueKeys.listPrefix(projectId) });
        void qc.invalidateQueries({ queryKey: issueKeys.all(projectId) });
      }
      // Bulk sprint moves can touch any sprint, so refresh every sprint scope.
      if (vars.op === "sprint") {
        void qc.invalidateQueries({ queryKey: sprintKeys.all });
        invalidateSprintList(qc, projectId);
      }
    },
  });
}

// ---------------------------------------------------------------- comments ---

export function useCommentMutations(issueId: ID) {
  const qc = useQueryClient();
  const { user } = useSession();
  const key = queryKeys.issues.comments(issueId);

  const create = useMutation({
    mutationFn: (body: string) => issuesApi.createComment(issueId, body),
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<IssueComment[]>(key);
      const optimistic: IssueComment = {
        id: `optimistic-${Date.now()}`,
        issue_id: issueId,
        author: user,
        body,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        edited: false,
      };
      qc.setQueryData<IssueComment[]>(key, (old) => [...(old ?? []), optimistic]);
      return { previous };
    },
    onError: (error, _body, context) => {
      qc.setQueryData(key, context?.previous ?? []);
      toast.error(error instanceof ApiError ? error.message : "Could not post the comment.");
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: queryKeys.issues.activity(issueId) });
    },
  });

  const update = useMutation({
    mutationFn: ({ commentId, body }: { commentId: ID; body: string }) =>
      issuesApi.updateComment(issueId, commentId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: queryKeys.issues.activity(issueId) });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Could not edit the comment.");
    },
  });

  const remove = useMutation({
    mutationFn: (commentId: ID) => issuesApi.deleteComment(issueId, commentId),
    onMutate: async (commentId) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<IssueComment[]>(key);
      qc.setQueryData<IssueComment[]>(key, (old) =>
        (old ?? []).filter((comment) => comment.id !== commentId),
      );
      return { previous };
    },
    onError: (error, _commentId, context) => {
      qc.setQueryData(key, context?.previous ?? []);
      toast.error(error instanceof ApiError ? error.message : "Could not delete the comment.");
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: queryKeys.issues.activity(issueId) });
    },
  });

  return { create, update, remove };
}

// ------------------------------------------------------------------- links ---

export function useLinkMutations(issueId: ID) {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.issues.detail(issueId) });
    void qc.invalidateQueries({ queryKey: queryKeys.issues.activity(issueId) });
  };

  const create = useMutation({
    mutationFn: ({ linkedIssueId, relation }: { linkedIssueId: ID; relation: string }) =>
      issuesApi.createLink(issueId, linkedIssueId, relation),
    onSuccess: invalidate,
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Could not add the link.");
    },
  });

  const remove = useMutation({
    mutationFn: (linkId: ID) => issuesApi.deleteLink(issueId, linkId),
    onSuccess: invalidate,
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Could not remove the link.");
    },
  });

  return { create, remove };
}

// ------------------------------------------------------------- attachments ---

export function useAttachmentUpload(
  issueId: ID,
  context: { projectId: ID; workspaceId: ID } | null,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      if (!context) throw new Error("Missing project context");
      return issuesApi.uploadIssueAttachment(file, {
        entityId: issueId,
        projectId: context.projectId,
        workspaceId: context.workspaceId,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.issues.detail(issueId) });
      void qc.invalidateQueries({ queryKey: queryKeys.issues.activity(issueId) });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Upload failed.");
    },
  });
}

export type { IssueComment, CodeLink, Sprint, IssueActivityEntry, StorageAvailability };

/** Stable flattened list of loaded issues for the current filters. */
export function useFlattenedIssues(
  data: InfiniteData<Paginated<IssueSummary>, unknown> | undefined,
): IssueSummary[] {
  return React.useMemo(
    () => (data ? data.pages.flatMap((page) => page.data) : []),
    [data],
  );
}
