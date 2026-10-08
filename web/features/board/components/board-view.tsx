"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { SquareKanban } from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { useProject } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { BoardColumn } from "@/components/board/board-column";
import { BoardDragOverlay } from "@/components/board/board-drag-overlay";
import { IssueFilterBar } from "@/components/board/issue-filter-bar";
import { IssuePreviewDrawer } from "@/components/board/issue-preview-drawer";
import { QuickCreateDialog } from "@/components/board/quick-create-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { Board, IssueSummary, ProjectStatus } from "@/types";

import {
  findColumnId,
  findIssue,
  moveIssue,
  neighborsOf,
  toLayout,
  type BoardLayout,
} from "../lib/board";
import { filterIssues } from "../lib/filters";
import {
  assigneePatch,
  labelsPatch,
  statusPatch,
} from "../lib/optimistic";
import {
  useBoard,
  useMoveIssue,
  useProjectSprints,
  useQuickUpdateIssue,
  sprintIndex,
} from "../hooks/use-board";
import { useBoardFilters } from "../hooks/use-board-filters";

function BoardSkeleton() {
  return (
    <div className="flex gap-3 p-4" aria-busy="true">
      {Array.from({ length: 5 }).map((_, columnIndex) => (
        <div
          key={columnIndex}
          className="flex w-[280px] shrink-0 flex-col gap-2 rounded-lg border border-border bg-muted/40 p-2.5"
        >
          <Skeleton className="h-4 w-24" />
          {Array.from({ length: 3 }).map((__, cardIndex) => (
            <Skeleton key={cardIndex} className="h-20 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Full board screen: filters, columns, drag & drop and issue peek. */
export function BoardView() {
  const { project, statuses: projectStatuses, labels } = useProject();
  const { workspace, members } = useWorkspace();
  const {
    filters,
    activeCount,
    hasFilters,
    setFilter,
    clearFilters,
    issueKey,
    openIssue,
    closeIssue,
  } = useBoardFilters();

  const boardQuery = useBoard(project.id);
  const sprintsQuery = useProjectSprints(project.id);
  const moveMutation = useMoveIssue(project.id);
  const quickMutation = useQuickUpdateIssue(project.id);

  const board = boardQuery.data;
  const statuses = board?.statuses ?? projectStatuses;
  const sprints = React.useMemo(
    () => sprintIndex(sprintsQuery.data),
    [sprintsQuery.data],
  );

  const [layout, setLayout] = React.useState<BoardLayout | null>(null);
  const [layoutSource, setLayoutSource] = React.useState<Board | undefined>(undefined);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [createFor, setCreateFor] = React.useState<ProjectStatus | null>(null);

  // Re-derive the drag layout whenever the server cache changes (documented
  // "adjust state during render" pattern — avoids a cascading effect render).
  if (board !== layoutSource) {
    setLayoutSource(board);
    if (board) setLayout(toLayout(board));
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const activeIssue = layout && activeId ? findIssue(layout, activeId) : null;

  const handleOpen = React.useCallback(
    (issue: IssueSummary) => openIssue(issue.key),
    [openIssue],
  );

  const handleStatusChange = React.useCallback(
    (issue: IssueSummary, status: ProjectStatus) => {
      quickMutation.mutate({
        issueId: issue.id,
        body: { status_id: status.id },
        optimistic: statusPatch(status),
      });
    },
    [quickMutation],
  );

  const handleAssigneeChange = React.useCallback(
    (issue: IssueSummary, userId: string | null) => {
      quickMutation.mutate({
        issueId: issue.id,
        body: { assignee_id: userId },
        optimistic: assigneePatch(userId, members),
      });
    },
    [members, quickMutation],
  );

  const handleLabelsChange = React.useCallback(
    (issue: IssueSummary, labelIds: string[]) => {
      quickMutation.mutate({
        issueId: issue.id,
        body: { labels: labelIds },
        optimistic: labelsPatch(labelIds, labels),
      });
    },
    [labels, quickMutation],
  );

  const handleDragStart = React.useCallback((event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  }, []);

  const handleDragOver = React.useCallback((event: DragOverEvent) => {
    if (!event.over) return;
    const overId = String(event.over.id);
    const activeIssueId = String(event.active.id);
    setLayout((previous) =>
      previous ? moveIssue(previous, activeIssueId, overId) : previous,
    );
  }, []);

  const handleDragEnd = React.useCallback(
    (event: DragEndEvent) => {
      setActiveId(null);
      if (!event.over || !layout) return;
      const issueId = String(event.active.id);
      const columnId = findColumnId(layout, issueId);
      if (!columnId) return;
      const { beforeId, afterId } = neighborsOf(layout, columnId, issueId);
      moveMutation.mutate({ issueId, statusId: columnId, beforeId, afterId });
    },
    [layout, moveMutation],
  );

  const handleDragCancel = React.useCallback(() => {
    setActiveId(null);
    if (board) setLayout(toLayout(board));
  }, [board]);

  const filteredColumns = React.useMemo(() => {
    if (!layout) return {} as Record<string, IssueSummary[]>;
    const result: Record<string, IssueSummary[]> = {};
    for (const status of layout.statuses) {
      result[status.id] = filterIssues(layout.columns[status.id] ?? [], filters);
    }
    return result;
  }, [layout, filters]);

  const matchingCount = React.useMemo(
    () => Object.values(filteredColumns).reduce((total, list) => total + list.length, 0),
    [filteredColumns],
  );

  if (boardQuery.isPending) {
    return <BoardSkeleton />;
  }

  if (boardQuery.isError) {
    return (
      <ErrorState
        error={boardQuery.error}
        onRetry={() => void boardQuery.refetch()}
        className="py-16"
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <h1 className="sr-only">{project.name} board</h1>
      <div className="border-b border-border px-4 py-2.5">
        <IssueFilterBar
          filters={filters}
          onChange={setFilter}
          onClear={clearFilters}
          activeCount={activeCount}
          members={members}
          labels={labels}
          sprints={sprintsQuery.data ?? []}
          resultCount={matchingCount}
        />
      </div>

      {hasFilters && matchingCount === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={SquareKanban}
            title="No issues match these filters."
            description="Try adjusting or clearing the filters above."
            action={
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4">
            {layout?.statuses.map((status) => (
              <BoardColumn
                key={status.id}
                status={status}
                issues={filteredColumns[status.id] ?? []}
                statuses={statuses}
                members={members}
                labels={labels}
                sprints={sprints}
                filtersActive={hasFilters}
                onOpen={handleOpen}
                onStatusChange={handleStatusChange}
                onAssigneeChange={handleAssigneeChange}
                onLabelsChange={handleLabelsChange}
                onQuickCreate={setCreateFor}
              />
            ))}
          </div>

          <BoardDragOverlay
            issue={activeIssue}
            statuses={statuses}
            members={members}
            labels={labels}
            sprints={sprints}
          />
        </DndContext>
      )}

      <IssuePreviewDrawer
        issueKey={issueKey}
        onOpenChange={(open) => {
          if (!open) closeIssue();
        }}
        issueBasePath={`/w/${workspace.slug}/projects/${project.key}/issues`}
        statuses={statuses}
        members={members}
        labels={labels}
        onQuickUpdate={(issueId, body, optimistic) =>
          quickMutation.mutate({ issueId, body, optimistic })
        }
      />

      <QuickCreateDialog
        key={createFor?.id ?? "none"}
        open={Boolean(createFor)}
        onOpenChange={(open) => {
          if (!open) setCreateFor(null);
        }}
        projectId={project.id}
        statuses={statuses}
        defaultStatusId={createFor?.id ?? null}
      />
    </div>
  );
}
