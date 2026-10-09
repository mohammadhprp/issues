"use client";

import { Mail, Plus, ShieldCheck, Trash2 } from "lucide-react";
import * as React from "react";

import { Section } from "@/components/common/section";
import { useSession } from "@/components/providers/session-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { UserAvatar } from "@/components/domain/user-avatar";
import { RoleGate } from "@/components/settings/role-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { isWorkspaceAdmin, isWorkspaceOwner, workspaceRoleLabel } from "@/features/settings/lib/roles";
import { relativeTime } from "@/lib/utils/format";
import type { WorkspaceInvite } from "@/lib/api/workspaces";
import type { Member, WorkspaceRole } from "@/types";

import {
  useInviteMember,
  useRemoveWorkspaceMember,
  useRevokeWorkspaceInvite,
  useUpdateMemberRole,
  useWorkspaceInvites,
} from "../hooks";

function InviteDialog({
  workspaceId,
  open,
  onOpenChange,
}: {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const invite = useInviteMember(workspaceId);
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<WorkspaceRole>("member");

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  function submit() {
    if (!emailValid) return;
    invite.mutate(
      { email: email.trim(), role },
      {
        onSuccess: () => {
          setEmail("");
          setRole("member");
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a member</DialogTitle>
          <DialogDescription>
            They&apos;ll receive an email invitation to join this workspace.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="invite-email">Email address</Label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              placeholder="person@example.com"
              aria-invalid={email.length > 0 && !emailValid}
              onChange={(event) => setEmail(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="invite-role">Role</Label>
            <Select value={role} onValueChange={(value) => setRole(value as WorkspaceRole)}>
              <SelectTrigger id="invite-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="member">Member</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!emailValid || invite.isPending} onClick={submit}>
            {invite.isPending ? "Sending…" : "Send invitation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Workspace Members settings (spec §48). */
export function MembersSection() {
  const { workspace, members } = useWorkspace();
  const { user } = useSession();
  const canManage = isWorkspaceAdmin(workspace.role);
  const isOwner = isWorkspaceOwner(workspace.role);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [removeTarget, setRemoveTarget] = React.useState<Member | null>(null);
  const [revokeTarget, setRevokeTarget] = React.useState<WorkspaceInvite | null>(null);

  const updateRole = useUpdateMemberRole(workspace.id);
  const removeMember = useRemoveWorkspaceMember(workspace.id);
  const invitesQuery = useWorkspaceInvites(workspace.id, canManage);
  const revokeInvite = useRevokeWorkspaceInvite(workspace.id);
  const invites = invitesQuery.data ?? [];

  const ownerCount = members.filter((member) => member.role === "owner").length;

  return (
    <Section
      title="Members"
      description={`${members.length} member${members.length === 1 ? "" : "s"} in ${workspace.name}.`}
      action={
        <RoleGate
          allowed={canManage}
          reason="Only workspace owners and admins can invite members."
        >
          <Button size="sm" onClick={() => setInviteOpen(true)}>
            <Plus />
            Invite
          </Button>
        </RoleGate>
      }
      flush
    >
      <ul className="divide-y divide-border">
        {members.map((member) => {
          const isSelf = member.user_id === user?.id;
          const isOwnerRow = member.role === "owner";
          const canEditRow = canManage && !isOwnerRow;
          const lastOwner = isOwnerRow && ownerCount <= 1;
          return (
            <li key={member.id} className="flex items-center gap-3 px-4 py-2.5">
              <UserAvatar user={member} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm text-foreground">{member.name}</span>
                  {isSelf ? <Badge variant="muted">You</Badge> : null}
                  {member.status !== "active" ? (
                    <Badge variant="warning">{member.status}</Badge>
                  ) : null}
                </div>
                <p className="truncate text-2xs text-muted-foreground">{member.email}</p>
              </div>

              {canEditRow ? (
                <Select
                  value={member.role}
                  onValueChange={(value) =>
                    updateRole.mutate({ memberId: member.id, role: value as WorkspaceRole })
                  }
                >
                  <SelectTrigger
                    className="h-8 w-[130px] text-xs"
                    aria-label={`Role for ${member.name}`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Member</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <span className="flex w-[130px] items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck className="size-3.5" />
                  {workspaceRoleLabel(member.role)}
                </span>
              )}

              <RoleGate
                allowed={canManage && !lastOwner && !isSelf}
                reason={
                  lastOwner
                    ? "The workspace must keep at least one owner."
                    : isSelf
                      ? "You can't remove yourself."
                      : "Only workspace owners and admins can remove members."
                }
              >
                <IconButton
                  label={`Remove ${member.name}`}
                  icon={<Trash2 />}
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setRemoveTarget(member)}
                />
              </RoleGate>
            </li>
          );
        })}
      </ul>

      {canManage && (invitesQuery.isPending || invites.length > 0) ? (
        <div className="border-t border-border">
          <div className="flex items-center gap-2 px-4 pt-3 pb-1.5">
            <Mail className="size-3.5 text-muted-foreground" />
            <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
              Pending invitations
            </span>
          </div>
          {invitesQuery.isPending ? (
            <div className="space-y-2 px-4 pb-3" aria-busy="true">
              {Array.from({ length: 2 }).map((_, index) => (
                <div key={index} className="flex items-center gap-3">
                  <Skeleton className="size-7 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-1/3" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-5 w-14 rounded-md" />
                </div>
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {invites.map((invite) => (
                <li key={invite.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                    aria-hidden="true"
                  >
                    <Mail className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-foreground">{invite.email}</p>
                    <p className="truncate text-2xs text-muted-foreground">
                      Invited {relativeTime(invite.created_at)}
                    </p>
                  </div>
                  <Badge variant="muted">{workspaceRoleLabel(invite.role)}</Badge>
                  <IconButton
                    label={`Revoke invitation for ${invite.email}`}
                    icon={<Trash2 />}
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setRevokeTarget(invite)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {!canManage ? (
        <p className="flex items-center gap-2 border-t border-border px-4 py-2.5 text-2xs text-muted-foreground">
          <ShieldCheck className="size-3.5" />
          {isOwner
            ? "You have full control of this workspace."
            : "Ask a workspace admin to change roles or invite people."}
        </p>
      ) : null}

      <InviteDialog
        workspaceId={workspace.id}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`Remove ${removeTarget?.name ?? "member"}?`}
        description="They lose access to this workspace and all of its projects."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (removeTarget) await removeMember.mutateAsync(removeTarget.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => !open && setRevokeTarget(null)}
        title={`Revoke invitation for ${revokeTarget?.email ?? "this person"}?`}
        description="They will no longer be able to use this invitation to join the workspace."
        confirmLabel="Revoke"
        destructive
        onConfirm={async () => {
          if (revokeTarget) await revokeInvite.mutateAsync(revokeTarget.id);
        }}
      />
    </Section>
  );
}
