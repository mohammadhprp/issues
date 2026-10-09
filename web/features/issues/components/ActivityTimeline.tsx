"use client";

import { History } from "lucide-react";
import * as React from "react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { IssueSummary, Member, ProjectStatus, Sprint } from "@/types";

import type { IssueActivityEntry } from "../types";

export interface ActivityTimelineProps {
  entries: IssueActivityEntry[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  statuses: ProjectStatus[];
  members: Member[];
  sprints: Sprint[];
  epics: IssueSummary[];
}

interface Lookups {
  status: Map<string, string>;
  member: Map<string, string>;
  sprint: Map<string, string>;
  epic: Map<string, string>;
}

function fieldLabel(field: string): string {
  switch (field) {
    case "title":
      return "title";
    case "description":
      return "description";
    case "type":
      return "type";
    case "priority":
      return "priority";
    case "assignee_id":
      return "assignee";
    case "reporter_id":
      return "reporter";
    case "sprint_id":
      return "sprint";
    case "epic_id":
      return "epic";
    case "parent_id":
      return "parent";
    case "labels":
      return "labels";
    case "status_id":
      return "status";
    default:
      return field;
  }
}

function describe(entry: IssueActivityEntry, lookups: Lookups): React.ReactNode {
  const meta = entry.metadata ?? {};
  switch (entry.event_type) {
    case "issue.created":
      return "created this issue";
    case "issue.deleted":
      return "archived this issue";
    case "issue.comment_added":
      return "commented";
    case "issue.comment_edited":
      return "edited a comment";
    case "issue.comment_deleted":
      return "deleted a comment";
    case "issue.attachment_added":
      return typeof meta.filename === "string"
        ? `attached ${meta.filename}`
        : "attached a file";
    case "issue.link_added": {
      const relation = typeof meta.relation === "string" ? meta.relation.replace(/_/g, " ") : "linked";
      return entry.new_value ? `${relation} ${entry.new_value}` : "added a link";
    }
    case "issue.link_removed":
      return "removed a link";
    case "issue.code_linked":
      return "linked a pull request";
    case "issue.code_state_changed":
      return "updated a linked pull request";
    case "issue.status_changed": {
      const to = entry.new_value ? lookups.status.get(entry.new_value) ?? entry.new_value : "—";
      const from = entry.old_value ? lookups.status.get(entry.old_value) ?? entry.old_value : null;
      return from ? `moved from ${from} to ${to}` : `moved to ${to}`;
    }
    case "issue.field_changed":
    default: {
      const field = entry.field ? fieldLabel(entry.field) : "an issue";
      const resolve = (value: string | null): string | null => {
        if (!value) return null;
        switch (entry.field) {
          case "assignee_id":
          case "reporter_id":
            return lookups.member.get(value) ?? value;
          case "sprint_id":
            return lookups.sprint.get(value) ?? value;
          case "epic_id":
            return lookups.epic.get(value) ?? value;
          case "status_id":
            return lookups.status.get(value) ?? value;
          default:
            return value;
        }
      };
      const next = resolve(entry.new_value);
      const prev = resolve(entry.old_value);
      if (entry.field === "labels") return "updated labels";
      if (entry.field === "title" || entry.field === "description") {
        return `updated the ${field}`;
      }
      if (!next) return `cleared ${field}`;
      return prev ? `changed ${field} from ${prev} to ${next}` : `set ${field} to ${next}`;
    }
  }
}

/** Issue activity timeline (spec §30) rendered from structured events. */
export function ActivityTimeline({
  entries,
  isLoading,
  isError,
  onRetry,
  statuses,
  members,
  sprints,
  epics,
}: ActivityTimelineProps) {
  const lookups = React.useMemo<Lookups>(
    () => ({
      status: new Map(statuses.map((status) => [status.id, status.name])),
      member: new Map(members.map((member) => [member.user_id, member.name])),
      sprint: new Map(sprints.map((sprint) => [sprint.id, sprint.name])),
      epic: new Map(epics.map((epic) => [epic.id, epic.title])),
    }),
    [statuses, members, sprints, epics],
  );

  const ordered = React.useMemo(
    () =>
      [...entries].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      ),
    [entries],
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <History className="size-4 text-muted-foreground" aria-hidden />
        <h3 className="text-sm font-semibold text-foreground">Activity</h3>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex gap-2">
              <Skeleton className="size-5 rounded-full" />
              <Skeleton className="h-3.5 flex-1" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
          <span>Couldn&apos;t load activity.</span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="font-medium text-primary hover:underline"
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : ordered.length === 0 ? (
        <EmptyState
          size="sm"
          icon={History}
          title="No activity yet"
          description="Changes to this issue will show up here."
        />
      ) : (
        <ol className="relative space-y-3 pl-1">
          {ordered.map((entry) => (
            <li key={entry.id} className="flex gap-2">
              <UserAvatar
                user={
                  entry.actor_id
                    ? {
                        id: entry.actor_id,
                        name: entry.actor_name ?? "Unknown",
                        avatar_url: entry.actor_avatar,
                      }
                    : null
                }
                size="xs"
              />
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {entry.actor_name ?? "Someone"}
                  </span>{" "}
                  {describe(entry, lookups)}
                </p>
                <span className={cn("text-2xs text-muted-foreground/80")}>
                  {relativeTime(entry.created_at)}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
