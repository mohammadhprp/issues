"use client";

import { Trash2, Users } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { useSession } from "@/components/providers/session-provider";
import { UserAvatar } from "@/components/domain/user-avatar";
import { workspaceRoleLabel } from "@/features/settings/lib/roles";
import { relativeTime } from "@/lib/utils/format";
import type { ID, WorkspaceRole } from "@/types";

import { AdminTable, type AdminTableColumn } from "./admin-table";
import { useRemoveAdminWorkspaceMember } from "../hooks";
import { adminErrorMessage } from "../lib/errors";
import type { AdminWorkspaceMember } from "../types";

const ROLE_BADGE: Record<WorkspaceRole, "default" | "secondary" | "muted"> = {
  owner: "default",
  admin: "secondary",
  member: "muted",
};

/** Member roster of one workspace, with god-mode removal. */
export function AdminWorkspaceMemberList({
  workspaceId,
  members,
}: {
  workspaceId: ID;
  members: AdminWorkspaceMember[];
}) {
  const { user } = useSession();
  const remove = useRemoveAdminWorkspaceMember(workspaceId);
  const [target, setTarget] = React.useState<AdminWorkspaceMember | null>(null);

  function close() {
    setTarget(null);
    remove.reset();
  }

  const columns: AdminTableColumn<AdminWorkspaceMember>[] = [
    {
      id: "member",
      header: "Member",
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar
            user={{ id: row.user_id, name: row.name, avatar_url: null }}
            size="sm"
            showTooltip={false}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-medium text-foreground">{row.name}</span>
              {row.user_id === user?.id ? <Badge variant="muted">You</Badge> : null}
            </div>
            <p className="truncate text-2xs text-muted-foreground">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: "role",
      header: "Role",
      width: "w-[110px]",
      cell: (row) => (
        <Badge variant={ROLE_BADGE[row.role]}>{workspaceRoleLabel(row.role)}</Badge>
      ),
    },
    {
      id: "status",
      header: "Status",
      width: "w-[110px]",
      cell: (row) =>
        row.status === "active" ? (
          <span className="text-2xs text-muted-foreground">Active</span>
        ) : (
          <Badge variant="warning">{row.status}</Badge>
        ),
    },
    {
      id: "joined",
      header: "Joined",
      numeric: true,
      width: "w-[120px]",
      cell: (row) => (
        <span className="text-2xs text-muted-foreground">
          {relativeTime(row.created_at)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      width: "w-[80px]",
      cell: (row) => (
        <div className="flex justify-end">
          <IconButton
            label={`Remove ${row.name}`}
            icon={<Trash2 />}
            variant="ghost"
            size="icon-sm"
            onClick={() => setTarget(row)}
          />
        </div>
      ),
    },
  ];

  return (
    <>
      <AdminTable
        caption="Workspace members with role, membership status and join date."
        columns={columns}
        rows={members}
        getRowId={(row) => row.id}
        emptyState={
          <EmptyState
            icon={Users}
            size="sm"
            title="No members"
            description="This workspace has no members left."
          />
        }
      />

      <Dialog open={Boolean(target)} onOpenChange={(open) => (!open ? close() : undefined)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Remove {target?.name ?? "member"}?</DialogTitle>
            <DialogDescription>
              They lose access to this workspace and everything in it. Invite them again
              to restore access.
            </DialogDescription>
          </DialogHeader>
          {remove.error ? (
            <p role="alert" className="text-xs text-destructive">
              {adminErrorMessage(remove.error, "Could not remove this member.")}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={remove.isPending}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (!target) return;
                remove.mutate(target.user_id, { onSuccess: close });
              }}
            >
              {remove.isPending ? "Removing…" : "Remove member"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
