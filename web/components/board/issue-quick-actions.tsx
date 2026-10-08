"use client";

import { Check, Search, Tag, UserRound } from "lucide-react";
import * as React from "react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { labelColor } from "@/components/issues/labels";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getStatusMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";
import type { IssueSummary, Label, Member, ProjectStatus } from "@/types";

export interface IssueQuickActionsProps {
  issue: IssueSummary;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  onStatusChange: (status: ProjectStatus) => void;
  onAssigneeChange: (userId: string | null) => void;
  onLabelsChange: (labelIds: string[]) => void;
  className?: string;
}

/**
 * Compact status / assignee / label controls attached to a board card or
 * backlog row. Every control is keyboard reachable and labelled (spec §42, §57).
 */
function IssueQuickActions({
  issue,
  statuses,
  members,
  labels,
  onStatusChange,
  onAssigneeChange,
  onLabelsChange,
  className,
}: IssueQuickActionsProps) {
  const [assigneeOpen, setAssigneeOpen] = React.useState(false);
  const [labelOpen, setLabelOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const statusMeta = getStatusMeta(issue.status.category);
  const StatusIcon = statusMeta.icon;

  const filteredMembers = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return members;
    return members.filter(
      (member) =>
        member.name.toLowerCase().includes(needle) ||
        member.email.toLowerCase().includes(needle),
    );
  }, [members, query]);

  const stop = (event: React.PointerEvent | React.MouseEvent) => {
    event.stopPropagation();
  };

  return (
    <div
      className={cn("flex items-center gap-0.5", className)}
      onPointerDown={stop}
      onClick={stop}
    >
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Status: ${issue.status.name}`}
                className="text-muted-foreground hover:text-foreground"
              >
                <StatusIcon
                  className="size-3.5"
                  style={{ color: statusMeta.color }}
                  aria-hidden
                />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Change status</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="start" className="w-44">
          {statuses.map((status) => {
            const meta = getStatusMeta(status.category);
            const Icon = meta.icon;
            return (
              <DropdownMenuItem
                key={status.id}
                onSelect={() => onStatusChange(status)}
                className="gap-2"
              >
                <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />
                <span className="flex-1 truncate">{status.name}</span>
                {status.id === issue.status.id ? <Check className="size-3.5" /> : null}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <Popover
        open={assigneeOpen}
        onOpenChange={(open) => {
          setAssigneeOpen(open);
          if (!open) setQuery("");
        }}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={
                  issue.assignee ? `Assignee: ${issue.assignee.name}` : "Assign issue"
                }
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <UserAvatar user={issue.assignee} size="xs" showTooltip={false} />
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>Assign</TooltipContent>
        </Tooltip>
        <PopoverContent className="w-60 p-0">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Search className="size-3.5 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search people…"
              aria-label="Search assignees"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-56 overflow-y-auto p-1">
            <button
              type="button"
              onClick={() => {
                onAssigneeChange(null);
                setAssigneeOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <UserRound className="size-4" />
              <span className="flex-1 text-left">Unassigned</span>
              {!issue.assignee ? <Check className="size-4" /> : null}
            </button>
            {filteredMembers.length === 0 ? (
              <p className="px-2 py-5 text-center text-xs text-muted-foreground">
                No people found.
              </p>
            ) : (
              filteredMembers.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => {
                    onAssigneeChange(member.user_id);
                    setAssigneeOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent"
                >
                  <UserAvatar user={member} size="sm" showTooltip={false} />
                  <span className="min-w-0 flex-1 truncate text-left text-foreground">
                    {member.name}
                  </span>
                  {member.user_id === issue.assignee?.id ? (
                    <Check className="size-4" />
                  ) : null}
                </button>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>

      <Popover open={labelOpen} onOpenChange={setLabelOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Edit labels"
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Tag className="size-3.5" />
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>Labels</TooltipContent>
        </Tooltip>
        <PopoverContent className="w-60 p-1">
          {labels.length === 0 ? (
            <p className="px-2 py-5 text-center text-xs text-muted-foreground">
              No labels yet. Create labels in project settings.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto">
              {labels.map((label) => {
                const checked = issue.labels.some((item) => item.id === label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    aria-pressed={checked}
                    onClick={() =>
                      onLabelsChange(
                        checked
                          ? issue.labels
                              .filter((item) => item.id !== label.id)
                              .map((item) => item.id)
                          : [...issue.labels.map((item) => item.id), label.id],
                      )
                    }
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: labelColor(label.color) }}
                      aria-hidden
                    />
                    <span className="flex-1 truncate text-left text-foreground">
                      {label.name}
                    </span>
                    {checked ? <Check className="size-4" /> : null}
                  </button>
                );
              })}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

export { IssueQuickActions };
