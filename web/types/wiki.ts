import type { ID, ISODateTime } from "./common";
import type { UserSummary } from "./user";

export interface WikiPageSummary {
  id: ID;
  workspace_id: ID;
  project_id: ID | null;
  title: string;
  icon: string | null;
  parent_id: ID | null;
  position: number;
  is_published: boolean;
  author: UserSummary | null;
  updated_at: ISODateTime;
}

export interface WikiPage extends WikiPageSummary {
  body: string | null;
  last_editor: UserSummary | null;
  children: WikiPageSummary[];
}
