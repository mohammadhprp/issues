import type { ID, ISODateTime } from "@/types";

/**
 * Team shape as returned by the API. `key` is optional server-side (it is
 * derived from the name when omitted), so it is nullable here even though the
 * shared `Team` type narrows it to `string`.
 */
export interface TeamRecord {
  id: ID;
  workspace_id: ID;
  name: string;
  key: string | null;
  description: string | null;
  icon: string | null;
  lead_id: ID | null;
  member_count: number;
  created_at: ISODateTime;
}

/** A team membership joined with its user profile. */
export interface TeamMemberRecord {
  id: ID;
  team_id: ID;
  user_id: ID;
  email: string;
  name: string;
  avatar_url: string | null;
  role: string;
  created_at: ISODateTime;
}

export interface CreateTeamInput {
  name: string;
  key?: string;
  description?: string;
  icon?: string;
  lead_id?: string;
}

export interface UpdateTeamInput {
  name?: string;
  key?: string;
  description?: string;
  icon?: string;
  lead_id?: string;
}
