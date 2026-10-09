import type { ID, ISODateTime } from "./common";

export type WorkspaceRole = "owner" | "admin" | "member";
export type MemberStatus = "active" | "invited" | "suspended";

export interface User {
  id: ID;
  email: string;
  name: string;
  avatar_url: string | null;
  timezone: string;
  is_super_admin: boolean;
  created_at: ISODateTime;
}

export interface UserSummary {
  id: ID;
  name: string;
  avatar_url: string | null;
}

export interface Workspace {
  id: ID;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  owner_id: ID;
  role: WorkspaceRole;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface Member {
  id: ID;
  user_id: ID;
  email: string;
  name: string;
  avatar_url: string | null;
  role: WorkspaceRole;
  status: MemberStatus;
  created_at: ISODateTime;
}

export interface SessionPayload {
  user: User;
  workspaces: Workspace[];
}
