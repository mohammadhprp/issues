"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { useSession } from "@/components/providers/session-provider";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import {
  deleteWorkspace as deleteWorkspaceRequest,
  inviteMember,
  listWorkspaceInvites,
  removeMember as removeMemberRequest,
  revokeWorkspaceInvite,
  updateMemberRole as updateMemberRoleRequest,
  updateWorkspace,
  type InviteMemberInput,
  type UpdateWorkspaceInput,
  type WorkspaceInvite,
} from "@/lib/api/workspaces";
import { queryKeys } from "@/lib/query/keys";
import type { ID, Member, Workspace, WorkspaceRole } from "@/types";

import {
  connectGitHub,
  connectGitLab,
  getNotificationPreferences,
  getSmtp,
  getWebhookHealth,
  linkRepository,
  listIntegrationRepositories,
  listIntegrations,
  syncIntegrationRepositories,
  sendTestEmail,
  updateNotificationPreference,
  updateSmtp,
} from "./api";
import type {
  Integration,
  IntegrationRepository,
  NotificationPreference,
  SmtpInput,
  SmtpSettings,
  WebhookHealth,
} from "./types";

export const settingsKeys = {
  smtp: (workspaceId: ID) => ["workspaces", workspaceId, "smtp"] as const,
  preferences: () => ["notification-preferences"] as const,
  invites: (workspaceId: ID) =>
    ["workspaces", workspaceId, "invites"] as const,
  integrations: (workspaceId: ID) =>
    ["workspaces", workspaceId, "integrations"] as const,
  repositories: (workspaceId: ID, integrationId: ID) =>
    ["workspaces", workspaceId, "integrations", integrationId, "repositories"] as const,
  webhooks: (workspaceId: ID, integrationId: ID) =>
    ["workspaces", workspaceId, "integrations", integrationId, "webhooks"] as const,
};

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

// -------------------------------------------------------------------- smtp --

export function useSmtp(workspaceId: ID, enabled: boolean) {
  return useQuery<SmtpSettings>({
    queryKey: settingsKeys.smtp(workspaceId),
    queryFn: ({ signal }) => getSmtp(workspaceId, signal),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

export function useUpdateSmtp(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SmtpInput) => updateSmtp(workspaceId, input),
    onSuccess: (settings) => {
      queryClient.setQueryData(settingsKeys.smtp(workspaceId), settings);
      toast.success("SMTP settings saved");
    },
    onError: (error) => {
      toast.error(message(error, "Could not save SMTP settings."));
    },
  });
}

export function useTestSmtp(workspaceId: ID) {
  return useMutation({
    mutationFn: (to: string) => sendTestEmail(workspaceId, to),
    onSuccess: () => toast.success("Test email sent"),
    onError: (error) => {
      toast.error(message(error, "Could not send the test email."));
    },
  });
}

// ----------------------------------------------------------- notifications --

export function useNotificationPreferences() {
  return useQuery<NotificationPreference[]>({
    queryKey: settingsKeys.preferences(),
    queryFn: ({ signal }) => getNotificationPreferences(signal),
    staleTime: 60_000,
  });
}

export function useUpdateNotificationPreference() {
  const queryClient = useQueryClient();
  const key = settingsKeys.preferences();
  return useMutation({
    mutationFn: (input: { event_type: string; in_app?: boolean; email?: boolean }) =>
      updateNotificationPreference(input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<NotificationPreference[]>(key);
      if (previous) {
        queryClient.setQueryData<NotificationPreference[]>(key, (items) =>
          (items ?? []).map((item) =>
            item.event_type === input.event_type ? { ...item, ...input } : item,
          ),
        );
      }
      return { previous };
    },
    onError: (error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error(message(error, "Could not update the preference."));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

// ------------------------------------------------------------ integrations --

export function useIntegrations(workspaceId: ID) {
  return useQuery<Integration[]>({
    queryKey: settingsKeys.integrations(workspaceId),
    queryFn: ({ signal }) => listIntegrations(workspaceId, signal),
    staleTime: 30_000,
  });
}

export function useConnectProvider(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      provider: "github" | "gitlab";
      baseUrl?: string;
      accessToken?: string;
    }) => {
      if (input.provider === "github") {
        return connectGitHub(workspaceId, { access_token: input.accessToken });
      }
      return connectGitLab(workspaceId, {
        base_url: input.baseUrl,
        access_token: input.accessToken,
      });
    },
    onSuccess: (integration) => {
      toast.success(
        `${integration.provider === "github" ? "GitHub" : "GitLab"} connected`,
      );
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.integrations(workspaceId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not connect the provider."));
    },
  });
}

export function useIntegrationRepositories(
  workspaceId: ID,
  integrationId: ID | null | undefined,
) {
  return useQuery<IntegrationRepository[]>({
    queryKey: settingsKeys.repositories(workspaceId, integrationId ?? "none"),
    queryFn: ({ signal }) =>
      listIntegrationRepositories(workspaceId, integrationId as ID, signal),
    enabled: Boolean(integrationId),
    staleTime: 30_000,
    retry: false,
  });
}

export function useSyncRepositories(workspaceId: ID, integrationId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => syncIntegrationRepositories(workspaceId, integrationId),
    onSuccess: (repositories) => {
      toast.success(`${repositories.length} repositories synced`);
      queryClient.setQueryData(
        settingsKeys.repositories(workspaceId, integrationId),
        repositories,
      );
    },
    onError: (error) => {
      toast.error(message(error, "Could not sync repositories."));
    },
  });
}

export function useLinkRepository(workspaceId: ID, integrationId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { repositoryId: ID; projectId: ID }) =>
      linkRepository(workspaceId, integrationId, input.repositoryId, input.projectId),
    onSuccess: (repository) => {
      toast.success(`${repository.full_name} linked`);
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.repositories(workspaceId, integrationId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not link the repository."));
    },
  });
}

export function useWebhookHealth(
  workspaceId: ID,
  integrationId: ID | null | undefined,
) {
  return useQuery<WebhookHealth>({
    queryKey: settingsKeys.webhooks(workspaceId, integrationId ?? "none"),
    queryFn: ({ signal }) =>
      getWebhookHealth(workspaceId, integrationId as ID, signal),
    enabled: Boolean(integrationId),
    staleTime: 15_000,
    retry: false,
  });
}

// -------------------------------------------------------------- workspace ---

export function useUpdateWorkspace(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWorkspaceInput) => updateWorkspace(workspaceId, input),
    onSuccess: (workspace: Workspace) => {
      toast.success("Workspace updated");
      void queryClient.invalidateQueries({ queryKey: queryKeys.session });
      queryClient.setQueryData(queryKeys.workspaces.detail(workspace.id), workspace);
    },
    onError: (error) => {
      toast.error(message(error, "Could not save the workspace."));
    },
  });
}

export function useInviteMember(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: InviteMemberInput) => inviteMember(workspaceId, input),
    onSuccess: (member: Member) => {
      toast.success(`Invitation sent to ${member.email}`);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.members(workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.invites(workspaceId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not send the invitation."));
    },
  });
}

export function useUpdateMemberRole(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: ID; role: WorkspaceRole }) =>
      updateMemberRoleRequest(workspaceId, memberId, role),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.members(workspaceId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not update the role."));
    },
  });
}

export function useRemoveWorkspaceMember(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: ID) => removeMemberRequest(workspaceId, memberId),
    onSuccess: () => {
      toast.success("Member removed");
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.members(workspaceId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not remove the member."));
    },
  });
}

/** Pending email invitations — only fetched for admins/owners. */
export function useWorkspaceInvites(workspaceId: ID, enabled: boolean) {
  return useQuery<WorkspaceInvite[]>({
    queryKey: settingsKeys.invites(workspaceId),
    queryFn: ({ signal }) => listWorkspaceInvites(workspaceId, signal),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

export function useRevokeWorkspaceInvite(workspaceId: ID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inviteId: ID) => revokeWorkspaceInvite(workspaceId, inviteId),
    onSuccess: () => {
      toast.success("Invitation revoked");
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.invites(workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.members(workspaceId),
      });
    },
    onError: (error) => {
      toast.error(message(error, "Could not revoke the invitation."));
    },
  });
}

/**
 * Deletes a workspace, then leaves it. The session is refetched before
 * navigating so `/w` no longer sees the deleted workspace and either opens
 * another one or shows the create-workspace screen.
 */
export function useDeleteWorkspace(workspaceId: ID) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { refetch } = useSession();
  return useMutation({
    mutationFn: () => deleteWorkspaceRequest(workspaceId),
    onSuccess: async () => {
      await refetch();
      queryClient.removeQueries({ queryKey: queryKeys.workspaces.detail(workspaceId) });
      toast.success("Workspace deleted");
      router.replace("/w");
    },
    onError: (error) => {
      toast.error(message(error, "Could not delete the workspace."));
    },
  });
}
