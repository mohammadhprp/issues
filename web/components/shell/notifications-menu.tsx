"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Inbox } from "lucide-react";
import * as React from "react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { IconButton } from "@/components/ui/icon-button";
import { listNotifications, markAllNotificationsRead } from "@/lib/api/notifications";
import { queryKeys } from "@/lib/query/keys";
import { relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

/** Bell menu surfacing recent unread notifications (spec §16). */
function NotificationsMenu() {
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);

  const query = useQuery({
    queryKey: queryKeys.notifications.list({ unread: true, limit: 8 }),
    queryFn: ({ signal }) => listNotifications({ unread: true, limit: 8 }, signal),
    enabled: open,
    retry: false,
  });

  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("All notifications marked as read");
    },
  });

  const items = query.data?.data ?? [];
  const unreadCount = items.length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={
            unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"
          }
          className="relative text-muted-foreground"
        >
          <Bell />
          {unreadCount > 0 ? (
            <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-sm font-semibold">Notifications</span>
          <IconButton
            label="Mark all as read"
            icon={<CheckCheck />}
            size="icon-sm"
            variant="ghost"
            disabled={items.length === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          />
        </div>
        <div className="max-h-80 overflow-y-auto">
          {query.isPending ? (
            <div className="space-y-3 p-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="flex gap-2">
                  <Skeleton className="size-6 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-3/4" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : query.isError ? (
            <ErrorState
              error={query.error}
              onRetry={() => void query.refetch()}
              title="Notifications unavailable"
              compact
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Inbox}
              size="sm"
              title="You're all caught up"
              description="Assignments, mentions and sprint updates land here."
            />
          ) : (
            <ul className="divide-y divide-border">
              {items.map((notification) => (
                <li
                  key={notification.id}
                  className={cn(
                    "flex gap-2.5 px-3 py-2.5",
                    !notification.read_at && "bg-accent/40",
                  )}
                >
                  {notification.actor ? (
                    <UserAvatar user={notification.actor} size="sm" showTooltip={false} />
                  ) : (
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <Bell className="size-3" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-foreground">{notification.title}</p>
                    {notification.body ? (
                      <p className="line-clamp-2 text-2xs text-muted-foreground">
                        {notification.body}
                      </p>
                    ) : null}
                    <p className="mt-0.5 text-2xs text-muted-foreground/80">
                      {relativeTime(notification.created_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export { NotificationsMenu };
