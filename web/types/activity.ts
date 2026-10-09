import type { ID, ISODateTime } from "./common";
import type { User } from "./user";

export interface ActivityEvent {
  id: ID;
  event_type: string;
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  metadata: Record<string, unknown> | null;
  actor: User | null;
  issue_id: ID | null;
  created_at: ISODateTime;
}
