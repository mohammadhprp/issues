import type { ID, ISODateTime } from "./common";

export interface Team {
  id: ID;
  workspace_id: ID;
  name: string;
  key: string;
  description: string | null;
  icon: string | null;
  lead_id: ID | null;
  member_count: number;
  created_at: ISODateTime;
}
