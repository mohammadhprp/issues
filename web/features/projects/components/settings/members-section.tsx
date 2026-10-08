"use client";

import { Plus, Trash2, UserPlus } from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { useProject } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { AssigneePicker } from "@/components/domain/assignee-picker";
import { UserAvatar } from "@/components/domain/user-avatar";
import { RoleGate } from "@/components/settings/role-gate";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { Member } from "@/types";

import { useAddProjectMember, useProjectMembers, useRemoveProjectMember } from "../../hooks";
import { PROJECT_ROLES, projectRoleLabel, useProjectPermissions } from "../../lib/roles";

function AddMemberDialog({
  projectId,
  members,
  existingUserIds,
  open,
  onOpenChange,
}: {
  projectId: string;
  members: Member[];
  existingUserIds: Set<string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const add = useAddProjectMember(projectId);
  const [userId, setUserId] = React.useState<string | null>(null);
  const [role, setRole] = React.useState("member");

  const candidates = members.filter((member) => !existingUserIds.has(member.user_id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add project member</DialogTitle>
          <DialogDescription>Give a workspace member a role on this project.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Person</Label>
            <AssigneePicker
              members={candidates}
              value={userId}
              onChange={setUserId}
              placeholder={candidates.length === 0 ? "Everyone is already a member" : "Select a person"}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-member-role">Role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="project-member-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_ROLES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {projectRoleLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!userId || add.isPending}
            onClick={() =>
              add.mutate(
                { user_id: userId as string, role },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {add.isPending ? "Adding…" : "Add member"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Project members with role assignment (spec §47). */
export function ProjectMembersSection() {
  const { project } = useProject();
  const { members: workspaceMembers } = useWorkspace();
  const permissions = useProjectPermissions(project);
  const canManage = permissions.canManageProject;

  const query = useProjectMembers(project.id);
  const remove = useRemoveProjectMember(project.id);
  const [addOpen, setAddOpen] = React.useState(false);
  const [removeTarget, setRemoveTarget] = React.useState<Member | null>(null);

  const projectMembers = React.useMemo(() => query.data ?? [], [query.data]);
  const existingUserIds = React.useMemo(
    () => new Set(projectMembers.map((member) => member.user_id)),
    [projectMembers],
  );

  return (
    <>
      <Section
        title="Members"
        description={`${projectMembers.length} member${projectMembers.length === 1 ? "" : "s"} on ${project.name}.`}
        action={
          <RoleGate
            allowed={canManage}
            reason="Only project admins can manage project members."
          >
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus />
              Add member
            </Button>
          </RoleGate>
        }
        flush
      >
        {query.isPending ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="size-7 rounded-full" />
                <Skeleton className="h-3.5 flex-1" />
                <Skeleton className="h-3.5 w-24" />
              </div>
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : projectMembers.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            <p>No members yet.</p>
            <RoleGate allowed={canManage} reason="Only project admins can manage members.">
              <Button size="sm" variant="outline" className="mt-2" onClick={() => setAddOpen(true)}>
                <UserPlus />
                Add the first member
              </Button>
            </RoleGate>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {projectMembers.map((member) => (
              <li key={member.id} className="flex items-center gap-3 px-4 py-2.5">
                <UserAvatar user={member} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-foreground">{member.name}</p>
                  <p className="truncate text-2xs text-muted-foreground">{member.email}</p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {projectRoleLabel(member.role)}
                </span>
                <RoleGate
                  allowed={canManage}
                  reason="Only project admins can remove members."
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
            ))}
          </ul>
        )}
      </Section>

      {addOpen ? (
        <AddMemberDialog
          projectId={project.id}
          members={workspaceMembers}
          existingUserIds={existingUserIds}
          open
          onOpenChange={setAddOpen}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`Remove ${removeTarget?.name ?? "member"}?`}
        description="They lose access to this project. Their workspace membership is unchanged."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (removeTarget) await remove.mutateAsync(removeTarget.id);
        }}
      />
    </>
  );
}
