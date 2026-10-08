"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ListTodo } from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { useProject } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { IssuePreviewDrawer } from "@/components/board/issue-preview-drawer";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { IssueSummary, ProjectStatus } from "@/types";

import { filterIssues } from "@/features/board/lib/filters";
import {
  assigneePatch,
  labelsPatch,
  statusPatch,
} from "@/features/board/lib/optimistic";
import { BacklogGroupView } from "./backlog-group";
import { BacklogToolbar } from "./backlog-toolbar";
import { BulkActionBar } from "./bulk-action-bar";
import { QuickCreateRow } from "./quick-create-row";
import { SprintPlanning } from "./sprint-planning";
import {
  useBacklogIssues,
  useBacklogSprints,
  useBulkAction,
  useMoveIssuesToSprint,
  useQuickUpdateIssue,
} from "../hooks/use-backlog";
import {
  BACKLOG_SORTS,
  useBacklogFilters,
} from "../hooks/use-backlog-filters";
import { buildBacklogGroups } from "../lib/groups";

function BacklogSkeleton() {
  return (
    <div className="space-y-3 p-4" aria-busy="true">
      {Array.from({ length: 3 }).map((_, groupIndex) => (
        <div key={groupIndex} className="rounded-lg border border-border bg-card">
          <div className="border-b border-border bg-muted/40 px-3 py-2">
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="space-y-1 p-2">
            {Array.from({ length: 3 }).map((__, rowIndex) => (
              <Skeleton key={rowIndex} className="h-8 w-full" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Backlog screen (spec §9): grouping, filters, bulk actions, quick create and
 * the self-contained Sprint Planning 2-pane view. */
export function BacklogView() {
  const { project, statuses, labels } = useProject();
  const { workspace, members } = useWorkspace();
  const {
    filters,
    activeCount,
    hasFilters,
    setFilter,
    clearFilters,
    view,
    setView,
    groupByEpic,
    setGroupByEpic,
    sort,
    setSort,
    planningSprintId,
    setPlanningSprintId,
    issueKey,
    openIssue,
    closeIssue,
  } = useBacklogFilters();

  const issuesQuery = useBacklogIssues(project.id, sort);
  const sprintsQuery = useBacklogSprints(project.id);
  const quickMutation = useQuickUpdateIssue(project.id);
  const bulkMutation = useBulkAction(project.id);
  const sprintMutation = useMoveIssuesToSprint(project.id);

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set());
  const [activeIssue, setActiveIssue] = React.useState<IssueSummary | null>(null);

  const allIssues = React.useMemo(
    () => issuesQuery.data?.data ?? [],
    [issuesQuery.data],
  );
  const sprints = React.useMemo(() => sprintsQuery.data ?? [], [sprintsQuery.data]);

  const filteredIssues = React.useMemo(
    () => filterIssues(allIssues, filters),
    [allIssues, filters],
  );

  const groups = React.useMemo(
    () => buildBacklogGroups(filteredIssues, sprints, groupByEpic),
    [filteredIssues, sprints, groupByEpic],
  );

  const selectedIssues = React.useMemo(
    () => allIssues.filter((issue) => selectedIds.has(issue.id)),
    [allIssues, selectedIds],
  );

  const defaultStatus = React.useMemo(
    () => statuses.find((status) => status.is_default) ?? statuses[0] ?? null,
    [statuses],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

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

  const handleSelectedChange = React.useCallback((issueId: string, checked: boolean) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (checked) next.add(issueId);
      else next.delete(issueId);
      return next;
    });
  }, []);

  const moveToSprint = React.useCallback(
    (sprintId: string, issueIds: string[]) => {
      sprintMutation.mutate({ sprintId, issueIds });
    },
    [sprintMutation],
  );

  const moveToBacklog = React.useCallback(
    (issueIds: string[]) => {
      bulkMutation.mutate({
        issueIds,
        op: "sprint",
        value: null,
        optimistic: { sprint_id: null },
        successMessage: `${issueIds.length} issue${
          issueIds.length === 1 ? "" : "s"
        } moved to backlog`,
      });
    },
    [bulkMutation],
  );

  function handleDragStart(event: DragStartEvent) {
    const issue = allIssues.find((item) => item.id === String(event.active.id)) ?? null;
    setActiveIssue(issue);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveIssue(null);
    if (!event.over) return;
    const issueId = String(event.active.id);
    const overData = event.over.data.current as
      | { dropSprintId?: string | null }
      | undefined;
    if (!overData || overData.dropSprintId === undefined) return;
    if (overData.dropSprintId === null) moveToBacklog([issueId]);
    else moveToSprint(overData.dropSprintId, [issueId]);
  }

  const groupQuickCreate = (group: (typeof groups)[number]) => {
    if (group.kind === "sprint" && group.sprint?.status === "completed") return null;
    if (!defaultStatus) return null;
    return (
      <QuickCreateRow
        projectId={project.id}
        statusId={defaultStatus.id}
        sprintId={group.dropSprintId}
        epicId={group.kind === "epic" ? (group.epic?.id ?? null) : null}
      />
    );
  };

  if (issuesQuery.isPending) {
    return <BacklogSkeleton />;
  }

  if (issuesQuery.isError) {
    return (
      <ErrorState
        error={issuesQuery.error}
        onRetry={() => void issuesQuery.refetch()}
        className="py-16"
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <h1 className="sr-only">{project.name} backlog</h1>
      <div className="flex flex-col gap-2 border-b border-border px-4 py-2.5">
        <BacklogToolbar
          filters={filters}
          onChange={setFilter}
          onClear={clearFilters}
          activeCount={activeCount}
          members={members}
          labels={labels}
          sprints={sprints}
          resultCount={filteredIssues.length}
          epicsHref={`/w/${workspace.slug}/projects/${project.key}/epics`}
          sort={sort}
          onSortChange={setSort}
          sortOptions={BACKLOG_SORTS}
          view={view}
          onViewChange={(next) => {
            if (next === "planning") setSelectedIds(new Set());
            setView(next);
          }}
          groupByEpic={groupByEpic}
          onToggleGroupByEpic={() => setGroupByEpic(!groupByEpic)}
        />
      </div>

      {view === "planning" ? (
        <div className="min-h-0 flex-1 p-4">
          <SprintPlanning
            sprints={sprints}
            issues={allIssues}
            filters={filters}
            selectedSprintId={planningSprintId}
            onSelectSprint={setPlanningSprintId}
            statuses={statuses}
            members={members}
            labels={labels}
            onOpen={handleOpen}
            onStatusChange={handleStatusChange}
            onAssigneeChange={handleAssigneeChange}
            onLabelsChange={handleLabelsChange}
            onMoveToSprint={moveToSprint}
            onMoveToBacklog={moveToBacklog}
          />
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveIssue(null)}
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            {allIssues.length === 0 && !hasFilters ? (
              <EmptyState
                icon={ListTodo}
                title="Your backlog is empty. Create the first issue."
                description="Issues created here stay in the backlog until you plan them into a sprint."
                action={
                  defaultStatus ? (
                    <QuickCreateRow
                      projectId={project.id}
                      statusId={defaultStatus.id}
                      label="Create issue"
                    />
                  ) : null
                }
              />
            ) : filteredIssues.length === 0 ? (
              <EmptyState
                icon={ListTodo}
                title="No issues match these filters."
                description="Try adjusting or clearing the filters above."
                action={
                  <Button variant="outline" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              groups.map((group) => (
                <BacklogGroupView
                  key={group.id}
                  group={group}
                  statuses={statuses}
                  members={members}
                  labels={labels}
                  selectedIds={selectedIds}
                  onSelectedChange={handleSelectedChange}
                  onOpen={handleOpen}
                  onStatusChange={handleStatusChange}
                  onAssigneeChange={handleAssigneeChange}
                  onLabelsChange={handleLabelsChange}
                  issuesLoading={issuesQuery.isFetching}
                  quickCreate={groupQuickCreate(group)}
                />
              ))
            )}
          </div>

          <DragOverlay dropAnimation={null}>
            {activeIssue ? (
              <div className="w-[480px] max-w-[80vw] rounded-md border border-border bg-popover px-3 py-2 text-sm font-medium text-popover-foreground shadow-lg">
                <span className="mr-2 font-mono text-xs text-muted-foreground">
                  {activeIssue.key}
                </span>
                <span className="truncate">{activeIssue.title}</span>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {view === "list" ? (
        <div className="px-4 pb-4">
          <BulkActionBar
            selectedIssues={selectedIssues}
            statuses={statuses}
            members={members}
            labels={labels}
            sprints={sprints}
            pending={bulkMutation.isPending}
            onClear={() => setSelectedIds(new Set())}
            onApply={(variables) =>
              bulkMutation.mutate(variables, {
                onSuccess: () => setSelectedIds(new Set()),
              })
            }
          />
        </div>
      ) : null}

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
    </div>
  );
}
