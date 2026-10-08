"use client";

import { Trash2 } from "lucide-react";
import * as React from "react";

import { Section } from "@/components/common/section";
import { RoleGate } from "@/components/settings/role-gate";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isWorkspaceOwner } from "@/features/settings/lib/roles";
import type { Workspace } from "@/types";

import { useDeleteWorkspace } from "../hooks";

/** Owner-only danger zone that permanently deletes the workspace and its data. */
export function DeleteWorkspaceSection({ workspace }: { workspace: Workspace }) {
  const remove = useDeleteWorkspace(workspace.id);
  const canDelete = isWorkspaceOwner(workspace.role);
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");

  const confirmed = typed.trim() === workspace.name;

  function handleOpenChange(next: boolean) {
    if (remove.isPending) return;
    setOpen(next);
    if (!next) setTyped("");
  }

  return (
    <>
      <Section
        title="Danger zone"
        description="Deleting a workspace permanently removes its projects, issues, wiki pages, files and members."
      >
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">This cannot be undone.</p>
          <RoleGate allowed={canDelete} reason="Only the workspace owner can delete it.">
            <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
              <Trash2 />
              Delete workspace
            </Button>
          </RoleGate>
        </div>
      </Section>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {workspace.name}?</DialogTitle>
            <DialogDescription>
              Every project, issue, wiki page, file and member in this workspace will be
              permanently deleted. Type the workspace name to confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="delete-ws-confirm">
              Type <span className="font-mono text-foreground">{workspace.name}</span> to confirm
            </Label>
            <Input
              id="delete-ws-confirm"
              value={typed}
              autoComplete="off"
              disabled={remove.isPending}
              onChange={(event) => setTyped(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={remove.isPending}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!confirmed || remove.isPending}
              onClick={() => remove.mutate()}
            >
              {remove.isPending ? "Deleting…" : "Delete workspace"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
