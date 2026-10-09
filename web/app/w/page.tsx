"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { RoleGate } from "@/components/settings/role-gate";
import { CreateWorkspaceDialog } from "@/components/shell/create-workspace-dialog";
import { FullPageLoader } from "@/components/shell/app-shell-skeleton";
import { WORKSPACE_CREATION_DISABLED_REASON } from "@/features/admin/lib/gating";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { acceptPendingInvites, listPendingInvites } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { useCanCreateWorkspace } from "@/lib/hooks/use-auth-config";

/**
 * Workspace entry point. Users with a workspace go straight into it. Users with
 * no workspace see any invitations addressed to their email (to join) and can
 * still create their own workspace.
 */
export default function WorkspaceIndexPage() {
  const { user, workspaces, isLoading, refetch } = useSession();
  const router = useRouter();
  const canCreate = useCanCreateWorkspace();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [joining, setJoining] = React.useState(false);

  const hasWorkspace = workspaces.length > 0;

  const invitesQuery = useQuery({
    queryKey: ["auth", "pending-invites"],
    queryFn: ({ signal }) => listPendingInvites(signal),
    enabled: Boolean(user) && !isLoading && !hasWorkspace,
    retry: false,
  });
  const invites = invitesQuery.data?.data ?? [];

  React.useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    const first = workspaces[0];
    if (first) router.replace(`/w/${first.slug}`);
  }, [user, workspaces, isLoading, router]);

  if (isLoading || user === null || hasWorkspace) {
    return <FullPageLoader />;
  }

  async function joinAll() {
    setJoining(true);
    try {
      const res = await acceptPendingInvites();
      toast.success(
        res.accepted === 1 ? "You joined the workspace" : `You joined ${res.accepted} workspaces`,
      );
      // Re-read the session so the new memberships are picked up, then enter the
      // first joined workspace (the redirect effect above does the navigation).
      await refetch();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not join the workspace.");
      setJoining(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-md space-y-5 rounded-lg border border-border bg-card p-8">
        {invites.length > 0 ? (
          <>
            <div className="space-y-1.5 text-center">
              <span className="mx-auto flex size-11 items-center justify-center rounded-lg bg-primary text-lg font-bold text-primary-foreground">
                I
              </span>
              <h1 className="text-lg font-semibold text-foreground">You&apos;re invited</h1>
              <p className="text-sm text-muted-foreground">
                Join the {invites.length === 1 ? "workspace" : "workspaces"} you were invited to,
                or create your own.
              </p>
            </div>
            <ul className="divide-y divide-border rounded-md border border-border">
              {invites.map((invite) => (
                <li key={invite.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-sm font-semibold text-foreground">
                    {invite.workspace_name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {invite.workspace_name}
                    </span>
                    <span className="block text-2xs capitalize text-muted-foreground">
                      Joining as {invite.role}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <Button className="w-full" onClick={() => void joinAll()} disabled={joining}>
              {joining ? "Joining…" : invites.length === 1 ? "Join workspace" : "Join all"}
            </Button>
            <RoleGate
              allowed={canCreate}
              reason={WORKSPACE_CREATION_DISABLED_REASON}
              className="w-full"
            >
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setCreateOpen(true)}
              >
                Create a new workspace instead
              </Button>
            </RoleGate>
          </>
        ) : (
          <div className="space-y-4 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-lg bg-primary text-lg font-bold text-primary-foreground">
              I
            </span>
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold text-foreground">Create your workspace</h1>
              <p className="text-sm text-muted-foreground">
                Workspaces hold your projects, teams and members. You can invite people once
                it&apos;s created.
              </p>
            </div>
            <RoleGate
              allowed={canCreate}
              reason={WORKSPACE_CREATION_DISABLED_REASON}
              className="w-full"
            >
              <Button className="w-full" onClick={() => setCreateOpen(true)}>
                Create workspace
              </Button>
            </RoleGate>
          </div>
        )}
      </div>
      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
