import { api } from "./client";
import type { SessionPayload, User } from "@/types";

export interface LoginInput {
  email: string;
  password: string;
  remember?: boolean;
}

export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

export function login(input: LoginInput): Promise<SessionPayload> {
  return api.post<SessionPayload>("/auth/login", input);
}

export function register(input: RegisterInput): Promise<SessionPayload> {
  return api.post<SessionPayload>("/auth/register", input);
}

export function logout(): Promise<void> {
  return api.post<void>("/auth/logout");
}

/** Returns the current user and every workspace they belong to. */
export function getSession(signal?: AbortSignal): Promise<SessionPayload> {
  return api.get<SessionPayload>("/auth/me", { signal });
}

/** Public instance flags that gate registration and workspace creation. */
export interface AuthConfig {
  registration_enabled: boolean;
  workspace_creation_enabled: boolean;
}

export function getAuthConfig(signal?: AbortSignal): Promise<AuthConfig> {
  return api.get<AuthConfig>("/auth/config", { signal });
}

/** Workspace invitations addressed to the signed-in user's email. */
export interface PendingInvite {
  id: string;
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  workspace_icon: string | null;
  role: string;
  created_at: string;
}

export function listPendingInvites(signal?: AbortSignal): Promise<{ data: PendingInvite[] }> {
  return api.get<{ data: PendingInvite[] }>("/auth/pending-invites", { signal });
}

export function acceptPendingInvites(): Promise<{ accepted: number }> {
  return api.post<{ accepted: number }>("/auth/pending-invites/accept");
}

export function forgotPassword(email: string): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/forgot-password", { email });
}

export function resetPassword(token: string, password: string): Promise<void> {
  return api.post<void>("/auth/reset-password", { token, password });
}

/** Update the signed-in user's profile (endpoint arrives with the user module). */
export function updateProfile(input: { name?: string; timezone?: string }): Promise<User> {
  return api.patch<User>("/users/me", input);
}
