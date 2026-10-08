import { arrayMove } from "@dnd-kit/sortable";

import type { Board, ID, IssueSummary, ProjectStatus } from "@/types";

/**
 * Mutable, drag-friendly projection of the board: statuses in order plus the
 * ordered issue ids for each status column. Keeping this separate from the
 * server `Board` shape lets the drag handlers run pure transformations.
 */
export interface BoardLayout {
  statuses: ProjectStatus[];
  columns: Record<ID, IssueSummary[]>;
}

export function toLayout(board: Board): BoardLayout {
  const columns: Record<ID, IssueSummary[]> = {};
  for (const status of board.statuses) {
    columns[status.id] = [...(board.issues[status.id] ?? [])];
  }
  return { statuses: [...board.statuses], columns };
}

export function findColumnId(
  layout: BoardLayout,
  issueId: string,
): ID | null {
  for (const status of layout.statuses) {
    if (layout.columns[status.id]?.some((issue) => issue.id === issueId)) {
      return status.id;
    }
  }
  return null;
}

export function isColumnId(layout: BoardLayout, id: string): boolean {
  return layout.statuses.some((status) => status.id === id);
}

export function findIssue(
  layout: BoardLayout,
  issueId: string,
): IssueSummary | null {
  for (const status of layout.statuses) {
    const found = layout.columns[status.id]?.find((issue) => issue.id === issueId);
    if (found) return found;
  }
  return null;
}

/**
 * Apply a drag-over to the layout: reorder inside a column or move the issue
 * between columns. `overId` is either a status (drop on the column) or an issue.
 */
export function moveIssue(
  layout: BoardLayout,
  activeId: string,
  overId: string,
): BoardLayout {
  const fromColumn = findColumnId(layout, activeId);
  const toColumn = isColumnId(layout, overId)
    ? overId
    : findColumnId(layout, overId);
  if (!fromColumn || !toColumn) return layout;

  if (fromColumn === toColumn) {
    const items = layout.columns[fromColumn] ?? [];
    const fromIndex = items.findIndex((issue) => issue.id === activeId);
    const toIndex = items.findIndex((issue) => issue.id === overId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return layout;
    return {
      ...layout,
      columns: { ...layout.columns, [fromColumn]: arrayMove(items, fromIndex, toIndex) },
    };
  }

  const sourceItems = layout.columns[fromColumn] ?? [];
  const moved = sourceItems.find((issue) => issue.id === activeId);
  if (!moved) return layout;

  const targetItems = layout.columns[toColumn] ?? [];
  const overIndex = targetItems.findIndex((issue) => issue.id === overId);
  const insertIndex = isColumnId(layout, overId)
    ? targetItems.length
    : overIndex < 0
      ? targetItems.length
      : overIndex;

  const nextTarget = [...targetItems];
  nextTarget.splice(insertIndex, 0, moved);

  return {
    ...layout,
    columns: {
      ...layout.columns,
      [fromColumn]: sourceItems.filter((issue) => issue.id !== activeId),
      [toColumn]: nextTarget,
    },
  };
}

export interface MoveNeighbors {
  beforeId: string | null;
  afterId: string | null;
}

/** Immediate neighbors (previous/next) of an issue inside a column. */
export function neighborsOf(
  layout: BoardLayout,
  columnId: ID,
  issueId: string,
): MoveNeighbors {
  const items = layout.columns[columnId] ?? [];
  const index = items.findIndex((issue) => issue.id === issueId);
  if (index === -1) return { beforeId: null, afterId: null };
  return {
    beforeId: items[index - 1]?.id ?? null,
    afterId: items[index + 1]?.id ?? null,
  };
}
