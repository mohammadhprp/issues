"use client";

import { Building2, FolderPlus, Plus, SquarePlus } from "lucide-react";
import * as React from "react";

import { useCommandMenu } from "@/components/providers/command-menu-provider";
import { CreateWorkspaceDialog } from "@/components/shell/create-workspace-dialog";
import { WORKSPACE_CREATION_DISABLED_REASON } from "@/features/admin/lib/gating";
import { useCanCreateWorkspace } from "@/lib/hooks/use-auth-config";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CreateProjectDialog } from "@/features/projects";

/**
 * Global quick-create entry point: issue creation seeds the command menu (which
 * owns the create-issue action), while projects and workspaces open their
 * dedicated dialogs directly.
 */
function QuickCreateMenu() {
  const { openMenu } = useCommandMenu();
  const canCreate = useCanCreateWorkspace();
  const [workspaceOpen, setWorkspaceOpen] = React.useState(false);
  const [projectOpen, setProjectOpen] = React.useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" className="gap-1.5">
            <Plus />
            Create
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => openMenu("issue")}>
            <SquarePlus />
            New issue
            <DropdownMenuShortcut>C</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setProjectOpen(true)}>
            <FolderPlus />
            New project
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => setWorkspaceOpen(true)}
            disabled={!canCreate}
            title={!canCreate ? WORKSPACE_CREATION_DISABLED_REASON : undefined}
          >
            <Building2 />
            New workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateProjectDialog open={projectOpen} onOpenChange={setProjectOpen} />
      <CreateWorkspaceDialog open={workspaceOpen} onOpenChange={setWorkspaceOpen} />
    </>
  );
}

export { QuickCreateMenu };
