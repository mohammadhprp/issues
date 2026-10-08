import type { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query/keys";
import type { Board, ID, IssueSummary, Paginated } from "@/types";

/** Fields that quick edits are allowed to patch optimistically. */
export type IssuePatch = Partial<IssueSummary>;

export function patchBoardIssue(
  board: Board | undefined,
  issueId: string,
  patch: IssuePatch,
): Board | undefined {
  if (!board) return board;
  let changed = false;
  const issues: Board["issues"] = {};
  for (const [statusId, list] of Object.entries(board.issues ?? {})) {
    issues[statusId] = list.map((issue) => {
      if (issue.id !== issueId) return issue;
      changed = true;
      return { ...issue, ...patch };
    });
  }
  return changed ? { ...board, issues } : board;
}

export function removeIssueFromBoard(
  board: Board | undefined,
  issueId: string,
): Board | undefined {
  if (!board) return board;
  let changed = false;
  const issues: Board["issues"] = {};
  for (const [statusId, list] of Object.entries(board.issues ?? {})) {
    const next = list.filter((issue) => issue.id !== issueId);
    if (next.length !== list.length) changed = true;
    issues[statusId] = next;
  }
  return changed ? { ...board, issues } : board;
}

/**
 * Move an issue to the end of a different status column (used by quick status
 * changes so the card relocates without a full refetch).
 */
export function relocateBoardIssue(
  board: Board | undefined,
  issueId: string,
  status: Board["statuses"][number],
): Board | undefined {
  if (!board) return board;
  const moved = Object.values(board.issues ?? {})
    .flat()
    .find((issue) => issue.id === issueId);
  if (!moved) return board;
  const issues: Board["issues"] = {};
  for (const [columnId, list] of Object.entries(board.issues ?? {})) {
    issues[columnId] = list.filter((issue) => issue.id !== issueId);
  }
  issues[status.id] = [...(issues[status.id] ?? []), { ...moved, status }];
  return { ...board, issues };
}

/**
 * Optimistically apply a position move to the board cache. Mirrors the backend
 * midpoint rule: insert relative to `beforeId`/`afterId`, else append.
 */
export function applyBoardMove(
  board: Board | undefined,
  issueId: string,
  statusId: ID,
  beforeId: string | null,
  afterId: string | null,
): Board | undefined {
  if (!board) return board;
  const status = board.statuses.find((item) => item.id === statusId);
  const moved = Object.values(board.issues ?? {})
    .flat()
    .find((issue) => issue.id === issueId);
  if (!status || !moved) return board;

  const next: Board["issues"] = {};
  for (const [columnId, list] of Object.entries(board.issues ?? {})) {
    next[columnId] = list.filter((issue) => issue.id !== issueId);
  }

  const target = next[statusId] ?? [];
  let index = target.length;
  if (beforeId) {
    const beforeIndex = target.findIndex((issue) => issue.id === beforeId);
    if (beforeIndex !== -1) index = beforeIndex + 1;
  } else if (afterId) {
    const afterIndex = target.findIndex((issue) => issue.id === afterId);
    if (afterIndex !== -1) index = afterIndex;
  }
  target.splice(index, 0, { ...moved, status });
  next[statusId] = target;

  return { ...board, issues: next };
}

export function patchIssuePage(
  page: Paginated<IssueSummary> | undefined,
  issueId: string,
  patch: IssuePatch,
): Paginated<IssueSummary> | undefined {
  if (!page || !Array.isArray(page.data)) return page;
  let changed = false;
  const data = page.data.map((issue) => {
    if (issue.id !== issueId) return issue;
    changed = true;
    return { ...issue, ...patch };
  });
  return changed ? { ...page, data } : page;
}

export function removeIssueFromPage(
  page: Paginated<IssueSummary> | undefined,
  issueId: string,
): Paginated<IssueSummary> | undefined {
  if (!page || !Array.isArray(page.data)) return page;
  const data = page.data.filter((issue) => issue.id !== issueId);
  return data.length === page.data.length ? page : { ...page, data };
}

/** Remove an issue from every cached board/list representation for a project. */
export function removeIssueEverywhere(
  queryClient: QueryClient,
  projectId: ID,
  issueId: string,
): void {
  queryClient.setQueryData<Board>(queryKeys.projects.board(projectId), (board) =>
    removeIssueFromBoard(board, issueId),
  );
  queryClient.setQueriesData<Paginated<IssueSummary>>(
    { queryKey: ["projects", projectId, "issues"] },
    (page) => removeIssueFromPage(page, issueId),
  );
}

/** Update every cached representation of an issue for a project. */
export function patchIssueEverywhere(
  queryClient: QueryClient,
  projectId: ID,
  issueId: string,
  patch: IssuePatch,
): void {
  queryClient.setQueryData<Board>(queryKeys.projects.board(projectId), (board) =>
    patchBoardIssue(board, issueId, patch),
  );
  queryClient.setQueriesData<Paginated<IssueSummary>>(
    { queryKey: ["projects", projectId, "issues"] },
    (page) => patchIssuePage(page, issueId, patch),
  );
}

type CacheSnapshot = Array<[readonly unknown[], unknown]>;

/** Snapshot every board/issue cache for a project so it can be rolled back. */
export function snapshotIssueCaches(
  queryClient: QueryClient,
  projectId: ID,
): CacheSnapshot {
  return [
    [queryKeys.projects.board(projectId), queryClient.getQueryData(queryKeys.projects.board(projectId))],
    ...queryClient.getQueriesData({ queryKey: ["projects", projectId, "issues"] }),
  ];
}

export function restoreIssueCaches(
  queryClient: QueryClient,
  snapshot: CacheSnapshot,
): void {
  for (const [key, data] of snapshot) {
    queryClient.setQueryData(key, data);
  }
}
