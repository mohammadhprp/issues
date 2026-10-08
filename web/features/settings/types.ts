import type { ID, ISODateTime } from "@/types";

/** `GET /workspaces/{id}/smtp` — the password is never returned (spec §16). */
export interface SmtpSettings {
  host: string;
  port: number;
  username: string;
  from_email: string;
  from_name: string;
  reply_to: string;
  tls: string;
  configured: boolean;
}

export interface SmtpInput {
  host: string;
  port: number;
  username: string;
  password?: string;
  from_email: string;
  from_name: string;
  reply_to: string;
  tls: string;
}

export interface NotificationPreference {
  event_type: string;
  in_app: boolean;
  email: boolean;
}

export type IntegrationProvider = "github" | "gitlab";

/** `GET /workspaces/{id}/integrations`. */
export interface Integration {
  id: ID;
  workspace_id: ID;
  provider: IntegrationProvider | string;
  status: string;
  install_id: string | null;
  external_url: string | null;
  config: Record<string, unknown>;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** A discovered external repository that can be linked to a project. */
export interface IntegrationRepository {
  id: ID;
  integration_id: ID;
  provider: IntegrationProvider | string;
  external_id: string;
  full_name: string;
  url: string | null;
  default_branch: string | null;
  project_id: ID | null;
  metadata: Record<string, unknown>;
  created_at: ISODateTime;
}

/** `GET /workspaces/{id}/integrations/{integrationId}/webhooks`. */
export interface WebhookHealth {
  connected: boolean;
  last_event: ISODateTime | null;
  last_success: ISODateTime | null;
  last_error: string | null;
  received: number;
  processed: number;
  failed: number;
}
