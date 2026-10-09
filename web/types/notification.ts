import type { ID, ISODateTime } from "./common";
import type { User } from "./user";

export type NotificationType =
  | "issue_assigned"
  | "issue_comment"
  | "issue_mentioned"
  | "issue_status_changed"
  | "sprint_started"
  | "sprint_completed"
  | "issue_high_priority"
  | "code_link_opened"
  | "code_link_merged";

export interface AppNotification {
  id: ID;
  type: NotificationType | string;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: ID | null;
  actor: User | null;
  read_at: ISODateTime | null;
  created_at: ISODateTime;
}
