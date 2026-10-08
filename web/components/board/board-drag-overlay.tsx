"use client";

import { DragOverlay } from "@dnd-kit/core";

import type { IssueSummary, Label, Member, ProjectStatus, Sprint } from "@/types";

import { IssueCardPreview } from "./issue-card";

export interface BoardDragOverlayProps {
  issue: IssueSummary | null;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  sprints: Map<string, Sprint>;
}

const noop = () => {
  /* overlay is non-interactive */
};

/** Rendered while dragging: a lifted, non-interactive copy of the card. */
function BoardDragOverlay({
  issue,
  statuses,
  members,
  labels,
  sprints,
}: BoardDragOverlayProps) {
  return (
    <DragOverlay dropAnimation={null}>
      {issue ? (
        <IssueCardPreview
          issue={issue}
          statuses={statuses}
          members={members}
          labels={labels}
          sprints={sprints}
          onOpen={noop}
          onStatusChange={noop}
          onAssigneeChange={noop}
          onLabelsChange={noop}
        />
      ) : null}
    </DragOverlay>
  );
}

export { BoardDragOverlay };
