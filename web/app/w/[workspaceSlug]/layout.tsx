"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams, usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { SidebarProvider } from "@/components/providers/sidebar-provider";
import { WorkspaceProvider } from "@/components/providers/workspace-provider";
import { AppShellSkeleton } from "@/components/shell/app-shell-skeleton";
import { Topbar } from "@/components/shell/topbar";
import { WorkspaceShortcuts } from "@/components/shell/workspace-shortcuts";
import { WorkspaceCommands } from "@/components/shell/workspace-commands";
import { WorkspaceSidebar } from "@/components/shell/workspace-sidebar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Building2, Plus } from "lucide-react";
import Link from "next/link";

import { CreateWorkspaceDialog } from "@/components/shell/create-workspace-dialog";
import { RoleGate } from "@/components/settings/role-gate";
import { CreateIssueProvider } from "@/features/issues";
import { WORKSPACE_CREATION_DISABLED_REASON } from "@/features/admin/lib/gating";
import { listProjects } from "@/lib/api/projects";
import { useCanCreateWorkspace } from "@/lib/hooks/use-auth-config";
import { useWorkspaceBySlug, useWorkspaceMembers } from "@/lib/hooks/use-workspace";
import { queryKeys } from "@/lib/query/keys";

/**
 * Workspace shell: resolves the workspace from the URL slug, enforces the
 * client-side auth guard for `/w/*`, and renders the sidebar + topbar chrome.
 */
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams<{ workspaceSlug: string }>();
  const slug = params.workspaceSlug;
  const { user, isLoading } = useSession();
  const { workspace, isLoading: workspaceLoading } = useWorkspaceBySlug(slug);
  const router = useRouter();
  const pathname = usePathname();
  const canCreate = useCanCreateWorkspace();
  const [createOpen, setCreateOpen] = React.useState(false);

  React.useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, user, pathname, router]);

  const membersQuery = useWorkspaceMembers(workspace?.id);
  const projectsQuery = useQuery({
    queryKey: queryKeys.workspaces.projects(workspace?.id ?? "none"),
    queryFn: () => listProjects(workspace?.id as string),
    enabled: Boolean(workspace?.id),
    staleTime: 60_000,
  });

  if (isLoading || workspaceLoading || user === null) {
    return <AppShellSkeleton />;
  }

  if (!workspace) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="w-full max-w-md">
          <EmptyState
            icon={Building2}
            title="Workspace not found"
            description={`We couldn't find a workspace with the slug “${slug}”. It may have been renamed, or you may not have access.`}
            action={
              <div className="flex items-center gap-2">
                <Button variant="outline" asChild>
                  <Link href="/w">Switch workspace</Link>
                </Button>
                <RoleGate allowed={canCreate} reason={WORKSPACE_CREATION_DISABLED_REASON}>
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus />
                    New workspace
                  </Button>
                </RoleGate>
              </div>
            }
          />
        </div>
        <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />
      </div>
    );
  }

  return (
    <SidebarProvider>
      <WorkspaceProvider
        workspace={workspace}
        members={membersQuery.data ?? []}
        projects={projectsQuery.data ?? []}
      >
        <CreateIssueProvider>
          <div className="flex h-dvh overflow-hidden bg-background">
            <WorkspaceSidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <Topbar />
              <main className="flex-1 overflow-y-auto">{children}</main>
            </div>
          </div>
          <WorkspaceShortcuts />
          <WorkspaceCommands />
        </CreateIssueProvider>
      </WorkspaceProvider>
    </SidebarProvider>
  );
}
