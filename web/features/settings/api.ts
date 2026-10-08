import { api } from "@/lib/api/client";
import type { ID, ListResponse } from "@/types";

import type {
  Integration,
  IntegrationRepository,
  NotificationPreference,
  SmtpInput,
  SmtpSettings,
  WebhookHealth,
} from "./types";

/** SMTP configuration (workspace admin only). */
export function getSmtp(workspaceId: ID, signal?: AbortSignal): Promise<SmtpSettings> {
  return api.get<SmtpSettings>(`/workspaces/${workspaceId}/smtp`, { signal });
}

export function updateSmtp(
  workspaceId: ID,
  input: SmtpInput,
): Promise<SmtpSettings> {
  return api.put<SmtpSettings>(`/workspaces/${workspaceId}/smtp`, input);
}

export function sendTestEmail(
  workspaceId: ID,
  to: string,
): Promise<{ status: string }> {
  return api.post<{ status: string }>(`/workspaces/${workspaceId}/smtp/test`, { to });
}

/** Per-event notification preferences for the signed-in user. */
export function getNotificationPreferences(
  signal?: AbortSignal,
): Promise<NotificationPreference[]> {
  return api.get<NotificationPreference[]>("/notification-preferences", { signal });
}

export function updateNotificationPreference(input: {
  event_type: string;
  in_app?: boolean;
  email?: boolean;
}): Promise<NotificationPreference[]> {
  return api.patch<NotificationPreference[]>("/notification-preferences", input);
}

/** Workspace code integrations. */
export async function listIntegrations(
  workspaceId: ID,
  signal?: AbortSignal,
): Promise<Integration[]> {
  const res = await api.get<ListResponse<Integration>>(
    `/workspaces/${workspaceId}/integrations`,
    { signal },
  );
  return res.data;
}

export function connectGitHub(
  workspaceId: ID,
  input: { access_token?: string; install_id?: string },
): Promise<Integration> {
  return api.post<Integration>(
    `/workspaces/${workspaceId}/integrations/github/connect`,
    input,
  );
}

export function connectGitLab(
  workspaceId: ID,
  input: { base_url?: string; access_token?: string },
): Promise<Integration> {
  return api.post<Integration>(
    `/workspaces/${workspaceId}/integrations/gitlab/connect`,
    input,
  );
}

export async function listIntegrationRepositories(
  workspaceId: ID,
  integrationId: ID,
  signal?: AbortSignal,
): Promise<IntegrationRepository[]> {
  const res = await api.get<ListResponse<IntegrationRepository>>(
    `/workspaces/${workspaceId}/integrations/${integrationId}/repositories`,
    { signal },
  );
  return res.data;
}

export function syncIntegrationRepositories(
  workspaceId: ID,
  integrationId: ID,
): Promise<IntegrationRepository[]> {
  return api
    .post<ListResponse<IntegrationRepository>>(
      `/workspaces/${workspaceId}/integrations/${integrationId}/repositories/sync`,
    )
    .then((res) => res.data);
}

export function linkRepository(
  workspaceId: ID,
  integrationId: ID,
  repositoryId: ID,
  projectId: ID,
): Promise<IntegrationRepository> {
  return api.post<IntegrationRepository>(
    `/workspaces/${workspaceId}/integrations/${integrationId}/repositories/${repositoryId}/link`,
    { project_id: projectId },
  );
}

export function getWebhookHealth(
  workspaceId: ID,
  integrationId: ID,
  signal?: AbortSignal,
): Promise<WebhookHealth> {
  return api.get<WebhookHealth>(
    `/workspaces/${workspaceId}/integrations/${integrationId}/webhooks`,
    { signal },
  );
}

export function replayWebhook(deliveryId: ID): Promise<{ status: string }> {
  return api.post<{ status: string }>(`/integrations/webhooks/${deliveryId}/replay`);
}
