"use client";

import { Check, ChevronsUpDown, Plus, Settings2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { CreateWorkspaceDialog } from "@/components/shell/create-workspace-dialog";
import { WORKSPACE_CREATION_DISABLED_REASON } from "@/features/admin/lib/gating";
import { useCanCreateWorkspace } from "@/lib/hooks/use-auth-config";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { avatarColor, initials, cn } from "@/lib/utils";
import type { Workspace } from "@/types";

function WorkspaceGlyph({ workspace, className }: { workspace: Workspace; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-md text-2xs font-semibold text-white",
        className,
      )}
      style={{ backgroundColor: avatarColor(workspace.id) }}
    >
      {initials(workspace.name)}
    </span>
  );
}

export interface WorkspaceSwitcherProps {
  workspace: Workspace;
  collapsed?: boolean;
}

/** Workspace switcher with a create action (spec §5 global sidebar). */
function WorkspaceSwitcher({ workspace, collapsed = false }: WorkspaceSwitcherProps) {
  const { workspaces } = useSession();
  const canCreate = useCanCreateWorkspace();
  const [createOpen, setCreateOpen] = React.useState(false);

  return (
    <div className="px-2 pt-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className={cn(
              "h-9 w-full justify-start gap-2 px-1.5 hover:bg-sidebar-accent",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? `Workspace: ${workspace.name}` : undefined}
          >
            <WorkspaceGlyph workspace={workspace} />
            {!collapsed ? (
              <>
                <span className="min-w-0 flex-1 truncate text-left text-sm font-semibold">
                  {workspace.name}
                </span>
                <ChevronsUpDown className="size-3.5 text-muted-foreground" />
              </>
            ) : null}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          {workspaces.map((item) => (
            <DropdownMenuItem key={item.id} asChild>
              <Link href={`/w/${item.slug}`} className="gap-2">
                <WorkspaceGlyph workspace={item} className="size-5 rounded" />
                <span className="flex-1 truncate">{item.name}</span>
                {item.id === workspace.id ? <Check className="size-4" /> : null}
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => setCreateOpen(true)}
            disabled={!canCreate}
            title={!canCreate ? WORKSPACE_CREATION_DISABLED_REASON : undefined}
          >
            <Plus />
            Create workspace
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/w/${workspace.slug}/settings`}>
              <Settings2 />
              Workspace settings
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

export { WorkspaceSwitcher, WorkspaceGlyph };
