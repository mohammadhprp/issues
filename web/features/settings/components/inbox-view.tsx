"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Inbox, Settings2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { UserAvatar } from "@/components/domain/user-avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api/notifications";
import { relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { AppNotification, Paginated } from "@/types";

import { notificationEventMeta } from "../lib/notification-events";

const PAGE_SIZE = 30;

function NotificationRow({
  notification,
  slug,
  pending,
  onRead,
}: {
  notification: AppNotification;
  slug: string;
  pending: boolean;
  onRead: (notification: AppNotification) => void;
}) {
  const meta = notificationEventMeta(notification.type);
  const Icon = meta.icon;
  const unread = !notification.read_at;
  const href =
    notification.entity_type === "issue" && notification.entity_id
      ? `/w/${slug}/my-work?tab=recent`
      : undefined;

  const content = (
    <div className="flex gap-3 px-4 py-3">
      <span className="relative shrink-0">
        {notification.actor ? (
          <UserAvatar user={notification.actor} size="md" showTooltip={false} />
        ) : (
          <span className="flex size-7 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Icon className="size-3.5" />
          </span>
        )}
        {unread ? (
          <span
            className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-card bg-primary"
            aria-label="Unread"
          />
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm", unread ? "font-medium text-foreground" : "text-foreground/90")}>
          {notification.title}
        </p>
        {notification.body ? (
          <p className="line-clamp-2 text-xs text-muted-foreground">{notification.body}</p>
        ) : null}
        <p className="mt-0.5 text-2xs text-muted-foreground/80">
          {meta.label} · {relativeTime(notification.created_at)}
        </p>
      </div>
      {unread ? (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 self-start"
          disabled={pending}
          onClick={() => onRead(notification)}
        >
          Mark read
        </Button>
      ) : null}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block transition-colors hover:bg-accent/50">
        {content}
      </Link>
    );
  }
  return <div>{content}</div>;
}

/** Inbox (spec §16): in-app notifications with read controls + preferences link. */
export function InboxView() {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = React.useState(false);

  const query = useInfiniteQuery({
    queryKey: [
      "notifications",
      { workspaceId: workspace.id, unread: unreadOnly, limit: PAGE_SIZE },
    ],
    queryFn: ({ pageParam, signal }) =>
      listNotifications(
        {
          workspaceId: workspace.id,
          unread: unreadOnly || undefined,
          limit: PAGE_SIZE,
          cursor: pageParam,
        },
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: Paginated<AppNotification>) => last.next_cursor ?? undefined,
    staleTime: 15_000,
  });

  const notifications = React.useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  );

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["notifications"] });

  const markRead = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => void invalidate(),
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : "Could not mark as read."),
  });

  const markAll = useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      toast.success("All notifications marked as read");
      void invalidate();
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : "Could not mark all as read."),
  });

  const hasUnread = notifications.some((item) => !item.read_at);

  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-4 p-4 md:p-6">
      <PageHeader
        title="Inbox"
        description="Assignments, mentions, comments and sprint updates."
        actions={
          <div className="flex items-center gap-2">
            <Toggle
              variant="outline"
              size="sm"
              pressed={unreadOnly}
              onPressedChange={setUnreadOnly}
              aria-label="Show unread only"
            >
              <Bell />
              Unread
            </Toggle>
            <Button
              variant="outline"
              size="sm"
              disabled={!hasUnread || markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              <CheckCheck />
              Mark all read
            </Button>
          </div>
        }
      />

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        {query.isPending ? (
          <div className="space-y-3 p-4" aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex gap-3">
                <Skeleton className="size-7 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={unreadOnly ? "No unread notifications" : "You're all caught up"}
            description={
              unreadOnly
                ? "You've read everything. Turn off the unread filter to see older items."
                : "New assignments, mentions and sprint updates will land here."
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {notifications.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                slug={workspace.slug}
                pending={markRead.isPending && markRead.variables === notification.id}
                onRead={(item) => markRead.mutate(item.id)}
              />
            ))}
          </div>
        )}
      </section>

      {query.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            size="sm"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        </div>
      ) : null}

      <div className="flex items-center justify-center">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/w/${workspace.slug}/settings?section=notifications`}>
            <Settings2 />
            Notification preferences
          </Link>
        </Button>
      </div>
    </div>
  );
}
