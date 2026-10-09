"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import type { AuthConfig } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import type { ID } from "@/types";

import {
  ADMIN_PAGE_SIZE,
  deleteAdminWorkspace,
  getAdminSettings,
  getAdminStats,
  getAdminWorkspace,
  listAdminUsers,
  listAdminWorkspaces,
  removeAdminWorkspaceMember,
  updateAdminSettings,
  updateAdminUser,
} from "../api";
import { applySettingsPatch } from "../lib/settings";
import type { AdminSettings, AdminSettingsPatch, AdminUserPatch } from "../types";

export const adminKeys = {
  all: ["admin"] as const,
  settings: ["admin", "settings"] as const,
  stats: ["admin", "stats"] as const,
  users: (q: string) => ["admin", "users", { q }] as const,
  workspaces: (q: string) => ["admin", "workspaces", { q }] as const,
  workspace: (id: ID) => ["admin", "workspace", id] as const,
};

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

// ---------------------------------------------------------------- settings --

export function useAdminSettings() {
  return useQuery<AdminSettings>({
    queryKey: adminKeys.settings,
    queryFn: ({ signal }) => getAdminSettings(signal),
    staleTime: 30_000,
    retry: false,
  });
}

/**
 * Optimistically applies the toggle to both the admin settings and the public
 * auth config (which drives the login/register/workspace-creation UI). Rolls
 * both back when the server refuses the change.
 */
export function useUpdateAdminSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: AdminSettingsPatch) => updateAdminSettings(patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: adminKeys.settings });
      await queryClient.cancelQueries({ queryKey: queryKeys.authConfig });
      const previous = queryClient.getQueryData<AdminSettings>(adminKeys.settings);
      const previousAuth = queryClient.getQueryData<AuthConfig>(queryKeys.authConfig);
      queryClient.setQueryData<AdminSettings>(adminKeys.settings, (current) =>
        applySettingsPatch(current, patch),
      );
      queryClient.setQueryData<AuthConfig>(queryKeys.authConfig, (current) =>
        applySettingsPatch(current, patch),
      );
      return { previous, previousAuth };
    },
    onSuccess: (settings) => {
      queryClient.setQueryData(adminKeys.settings, settings);
      queryClient.setQueryData(queryKeys.authConfig, settings);
      toast.success("Settings saved");
    },
    onError: (error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(adminKeys.settings, context.previous);
      if (context?.previousAuth) {
        queryClient.setQueryData(queryKeys.authConfig, context.previousAuth);
      }
      toast.error(message(error, "Could not save settings. Your change was reverted."));
    },
  });
}

// ------------------------------------------------------------------ stats ----

export function useAdminStats() {
  return useQuery({
    queryKey: adminKeys.stats,
    queryFn: ({ signal }) => getAdminStats(signal),
    staleTime: 30_000,
    retry: false,
  });
}

// ------------------------------------------------------------------ users ----

export function useAdminUsers(q: string) {
  return useInfiniteQuery({
    queryKey: adminKeys.users(q),
    queryFn: ({ pageParam, signal }) =>
      listAdminUsers({ q, limit: ADMIN_PAGE_SIZE, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    retry: false,
  });
}

/** Errors are read from the returned mutation by the caller so they show inline per row. */
export function useUpdateAdminUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: ID; patch: AdminUserPatch }) =>
      updateAdminUser(id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.stats });
    },
  });
}

// ------------------------------------------------------------- workspaces ----

export function useAdminWorkspaces(q: string) {
  return useInfiniteQuery({
    queryKey: adminKeys.workspaces(q),
    queryFn: ({ pageParam, signal }) =>
      listAdminWorkspaces({ q, limit: ADMIN_PAGE_SIZE, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    retry: false,
  });
}

export function useAdminWorkspace(id: ID) {
  return useQuery({
    queryKey: adminKeys.workspace(id),
    queryFn: ({ signal }) => getAdminWorkspace(id, signal),
    retry: false,
  });
}

/** Deletion errors are shown inline by the confirm dialog, not as a toast. */
export function useDeleteAdminWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: ID) => deleteAdminWorkspace(id),
    onSuccess: (_result, id) => {
      toast.success("Workspace deleted");
      queryClient.removeQueries({ queryKey: adminKeys.workspace(id) });
      void queryClient.invalidateQueries({ queryKey: ["admin", "workspaces"] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.stats });
      void queryClient.invalidateQueries({ queryKey: queryKeys.session });
    },
  });
}

/** Member removal errors (e.g. `last_owner`) are shown inline by the dialog. */
export function useRemoveAdminWorkspaceMember(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: ID) => removeAdminWorkspaceMember(workspaceId, userId),
    onSuccess: () => {
      toast.success("Member removed");
      void queryClient.invalidateQueries({ queryKey: adminKeys.workspace(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: ["admin", "workspaces"] });
    },
  });
}
