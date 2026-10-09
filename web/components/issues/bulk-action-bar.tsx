"use client";

import { Flag, Tag, Timer, Trash2, UserRound, CircleDot, X } from "lucide-react";
import * as React from "react";

import { getPriorityMeta, getStatusMeta } from "@/lib/issue-meta";
import { labelColor } from "@/components/issues/labels";
import { cn } from "@/lib/utils";
import type { IssueSummary, Label, Member, ProjectStatus, Sprint, User } from "@/types";

import type { BulkOperation } from "../../features/issues/api";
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

export interface BulkApplyArgs {
  op: BulkOperation;
  value?: unknown;
  patch?: Partial<IssueSummary>;
}

export interface BulkActionBarProps {
  count: number;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  sprints: Sprint[];
  pending?: boolean;
  onClear: () => void;
  onApply: (args: BulkApplyArgs) => void;
}

function memberToUser(member: Member): User {
  return {
    id: member.user_id,
    email: member.email,
    name: member.name,
    avatar_url: member.avatar_url,
    timezone: "UTC",
    is_super_admin: false,
    created_at: member.created_at,
  };
}

const triggerClass =
  "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:bg-accent";

/** Floating bulk-action toolbar shown while rows are selected (spec §46). */
export function BulkActionBar({
  count,
  statuses,
  members,
  labels,
  sprints,
  pending,
  onClear,
  onApply,
}: BulkActionBarProps) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  if (count === 0) return null;

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-border bg-popover p-1 shadow-xl">
          <span className="px-2 text-xs font-medium text-foreground">
            {count} selected
          </span>
          <span className="h-5 w-px bg-border" aria-hidden />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={triggerClass} disabled={pending}>
                <CircleDot className="size-3.5 text-muted-foreground" />
                Status
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top">
              <DropdownMenuLabel>Change status</DropdownMenuLabel>
              {[...statuses]
                .sort((a, b) => a.position - b.position)
                .map((status) => {
                  const meta = getStatusMeta(status.category);
                  const Icon = meta.icon;
                  return (
                    <DropdownMenuItem
                      key={status.id}
                      onSelect={() =>
                        onApply({ op: "status", value: status.id, patch: { status } })
                      }
                    >
                      <Icon style={{ color: meta.color }} />
                      {status.name}
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={triggerClass} disabled={pending}>
                <Flag className="size-3.5 text-muted-foreground" />
                Priority
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top">
              <DropdownMenuLabel>Change priority</DropdownMenuLabel>
              {(["urgent", "high", "medium", "low"] as const).map((priority) => {
                const meta = getPriorityMeta(priority);
                const Icon = meta.icon;
                return (
                  <DropdownMenuItem
                    key={priority}
                    onSelect={() =>
                      onApply({ op: "priority", value: priority, patch: { priority } })
                    }
                  >
                    <Icon style={{ color: meta.color }} />
                    {meta.label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={triggerClass} disabled={pending}>
                <UserRound className="size-3.5 text-muted-foreground" />
                Assign
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" className="max-h-72 overflow-y-auto">
              <DropdownMenuLabel>Assign to</DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() => onApply({ op: "assign", value: null, patch: { assignee: null } })}
              >
                Unassigned
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {members.map((member) => (
                <DropdownMenuItem
                  key={member.id}
                  onSelect={() =>
                    onApply({
                      op: "assign",
                      value: member.user_id,
                      patch: { assignee: memberToUser(member) },
                    })
                  }
                >
                  {member.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={triggerClass} disabled={pending}>
                <Tag className="size-3.5 text-muted-foreground" />
                Label
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top">
              <DropdownMenuLabel>Add label</DropdownMenuLabel>
              {labels.length === 0 ? (
                <div className="px-2 py-4 text-center text-xs text-muted-foreground">
                  No labels yet.
                </div>
              ) : (
                labels.map((label) => (
                  <DropdownMenuItem
                    key={label.id}
                    onSelect={() => onApply({ op: "label", value: label.id })}
                  >
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: labelColor(label.color) }}
                      aria-hidden
                    />
                    {label.name}
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={triggerClass} disabled={pending}>
                <Timer className="size-3.5 text-muted-foreground" />
                Sprint
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" className="max-h-72 overflow-y-auto">
              <DropdownMenuLabel>Move to sprint</DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() => onApply({ op: "sprint", value: null, patch: { sprint_id: null } })}
              >
                Backlog (no sprint)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {sprints.map((sprint) => (
                <DropdownMenuItem
                  key={sprint.id}
                  onSelect={() =>
                    onApply({ op: "sprint", value: sprint.id, patch: { sprint_id: sprint.id } })
                  }
                >
                  {sprint.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <span className="h-5 w-px bg-border" aria-hidden />

          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirmDelete(true)}
            className={cn(
              triggerClass,
              "text-destructive hover:bg-destructive/10",
            )}
          >
            <Trash2 className="size-3.5" />
            Delete
          </button>

          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Clear selection"
            onClick={onClear}
            className="ml-0.5"
          >
            <X />
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${count} issue${count === 1 ? "" : "s"}?`}
        description="Issues are archived (soft-deleted) and can be recovered by an administrator."
        confirmLabel="Delete"
        destructive
        onConfirm={() => onApply({ op: "delete" })}
      />
    </>
  );
}
