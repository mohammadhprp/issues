import { api } from "./client";
import type { AppNotification, ID, Paginated } from "@/types";

export interface NotificationListParams {
  workspaceId?: ID;
  unread?: boolean;
  limit?: number;
  cursor?: string;
}

export function listNotifications(
  params: NotificationListParams = {},
  signal?: AbortSignal,
): Promise<Paginated<AppNotification>> {
  return api.get<Paginated<AppNotification>>("/notifications", {
    query: {
      workspace_id: params.workspaceId,
      unread: params.unread,
      limit: params.limit,
      cursor: params.cursor,
    },
    signal,
  });
}

export function markNotificationRead(id: ID): Promise<void> {
  return api.post<void>(`/notifications/${id}/read`);
}

export function markAllNotificationsRead(): Promise<void> {
  return api.post<void>("/notifications/read-all");
}
