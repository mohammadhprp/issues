import type { ID, ISODateTime, MemberStatus, WorkspaceRole } from "@/types";

/** `GET /admin/settings` — instance-wide switches. */
export interface AdminSettings {
  registration_enabled: boolean;
  workspace_creation_enabled: boolean;
}

export type AdminSettingsPatch = Partial<AdminSettings>;

/** `GET /admin/stats`. */
export interface AdminStats {
  users: number;
  active_users: number;
  super_admins: number;
  workspaces: number;
}

export interface AdminUser {
  id: ID;
  email: string;
  name: string;
  is_active: boolean;
  is_super_admin: boolean;
  workspace_count: number;
  created_at: ISODateTime;
}

export interface AdminUserPatch {
  is_active?: boolean;
  is_super_admin?: boolean;
}

export interface AdminWorkspaceOwner {
  id: ID;
  email: string;
  name: string;
}

/** Row in `GET /admin/workspaces`. */
export interface AdminWorkspace {
  id: ID;
  name: string;
  slug: string;
  icon: string | null;
  owner: AdminWorkspaceOwner | null;
  member_count: number;
  created_at: ISODateTime;
}

export interface AdminWorkspaceMember {
  id: ID;
  user_id: ID;
  email: string;
  name: string;
  role: WorkspaceRole;
  status: MemberStatus;
  created_at: ISODateTime;
}

/** `GET /admin/workspaces/{id}`. */
export interface AdminWorkspaceDetail {
  id: ID;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  owner: AdminWorkspaceOwner | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  members: AdminWorkspaceMember[];
}

export interface AdminCursorPage<T> {
  data: T[];
  next_cursor: string | null;
}
