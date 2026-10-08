"use client";

import {
  ArrowUpDown,
  Flag,
  Tag,
  Timer,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { PRIORITIES, getPriorityMeta, getStatusMeta } from "@/lib/issue-meta";
import { labelColor } from "@/components/issues/labels";
import type { IssueSummary, Label, Member, Priority, ProjectStatus, Sprint } from "@/types";

import { sprintSelectOptions } from "@/features/sprints/lib";
import {
  assigneePatch,
  statusPatch,
  sprintPatch,
} from "@/features/board/lib/optimistic";
import type { BulkActionVariables } from "../hooks/use-backlog";

export interface BulkActionBarProps {
  selectedIssues: IssueSummary[];
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  sprints: Sprint[];
  onClear: () => void;
  onApply: (variables: BulkActionVariables) => void;
  pending?: boolean;
}

/** Floating bar with the bulk operations required by spec §9 / §46. */
function BulkActionBar({
  selectedIssues,
  statuses,
  members,
  labels,
  sprints,
  onClear,
  onApply,
  pending = false,
}: BulkActionBarProps) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const issueIds = React.useMemo(() => selectedIssues.map((issue) => issue.id), [selectedIssues]);
  const count = selectedIssues.length;

  if (count === 0) return null;

  return (
    <>
      <div
        role="region"
        aria-label="Bulk actions"
        className="fixed bottom-4 left-1/2 z-40 flex w-fit max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-lg border border-border bg-popover px-3 py-2 shadow-lg"
      >
        <span className="mr-1 text-xs font-medium text-popover-foreground">
          {count} selected
        </span>

        <SearchableSelect
          value={null}
          onValueChange={(selected) => {
            if (!selected) return;
            const status = statuses.find((item) => item.id === selected);
            if (status) {
              onApply({
                issueIds,
                op: "status",
                value: status.id,
                optimistic: statusPatch(status),
              });
            }
          }}
          options={statuses.map((status) => {
            const meta = getStatusMeta(status.category);
            const Icon = meta.icon;
            return {
              value: status.id,
              label: status.name,
              icon: <Icon style={{ color: meta.color }} aria-hidden />,
            };
          })}
          placeholder="Status"
          searchPlaceholder="Search statuses…"
          aria-label="Move to status"
          trigger={
            <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
              <ArrowUpDown />
              Status
            </Button>
          }
        />

        <SearchableSelect
          value={null}
          onValueChange={(selected) => {
            if (!selected) return;
            onApply({
              issueIds,
              op: "priority",
              value: selected,
              optimistic: { priority: selected as Priority },
            });
          }}
          options={PRIORITIES.map((priority) => {
            const meta = getPriorityMeta(priority);
            const Icon = meta.icon;
            return {
              value: priority,
              label: meta.label,
              icon: <Icon style={{ color: meta.color }} aria-hidden />,
            };
          })}
          placeholder="Priority"
          searchPlaceholder="Search priorities…"
          aria-label="Set priority"
          trigger={
            <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
              <Flag />
              Priority
            </Button>
          }
        />

        <SearchableSelect
          value={null}
          onValueChange={(selected) => {
            if (!selected) return;
            if (selected === "unassigned") {
              onApply({
                issueIds,
                op: "assign",
                value: null,
                optimistic: { assignee: null },
              });
              return;
            }
            onApply({
              issueIds,
              op: "assign",
              value: selected,
              optimistic: assigneePatch(selected, members),
            });
          }}
          options={[
            { value: "unassigned", label: "Unassigned", icon: <UserRound /> },
            ...members.map((member) => ({
              value: member.user_id,
              label: member.name,
              keywords: [member.email],
            })),
          ]}
          placeholder="Assign"
          searchPlaceholder="Search people…"
          aria-label="Assign to"
          trigger={
            <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
              <UserRound />
              Assign
            </Button>
          }
        />

        {labels.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
                <Tag />
                Label
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              <DropdownMenuLabel>Add label</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {labels.map((label) => (
                <DropdownMenuItem
                  key={label.id}
                  onSelect={() =>
                    onApply({ issueIds, op: "label", value: label.id })
                  }
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: labelColor(label.color) }}
                    aria-hidden
                  />
                  <span className="truncate">{label.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        {sprints.length > 0 ? (
          <SearchableSelect
            value={null}
            onValueChange={(selected) => {
              if (!selected) return;
              if (selected === "backlog") {
                onApply({
                  issueIds,
                  op: "sprint",
                  value: null,
                  optimistic: sprintPatch(null),
                });
                return;
              }
              onApply({
                issueIds,
                op: "sprint",
                value: selected,
                optimistic: sprintPatch(selected),
              });
            }}
            options={[{ value: "backlog", label: "Backlog" }, ...sprintSelectOptions(sprints)]}
            placeholder="Sprint"
            searchPlaceholder="Search sprints…"
            aria-label="Move to sprint"
            trigger={
              <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
                <Timer />
                Sprint
              </Button>
            }
          />
        ) : null}

        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs text-destructive hover:text-destructive"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 />
          Delete
        </Button>

        <span className="mx-1 h-4 w-px bg-border" aria-hidden />

        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Clear selection"
          onClick={onClear}
          disabled={pending}
        >
          <X />
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${count} issue${count === 1 ? "" : "s"}?`}
        description="Archived issues are removed from the backlog and board. This cannot be undone from the UI."
        confirmLabel="Delete issues"
        destructive
        onConfirm={() =>
          onApply({
            issueIds,
            op: "delete",
            value: null,
            remove: true,
            successMessage: `${count} issue${count === 1 ? "" : "s"} archived`,
          })
        }
      />
    </>
  );
}

export { BulkActionBar };
