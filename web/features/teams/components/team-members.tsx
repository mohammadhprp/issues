"use client";

import { Crown, Trash2, UserPlus, Users } from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { UserAvatar } from "@/components/domain/user-avatar";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { RoleGate } from "@/components/settings/role-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";

import { useRemoveTeamMember, useTeamMembers } from "../hooks";
import type { TeamMemberRecord, TeamRecord } from "../types";
import { AddMemberDialog } from "./team-dialogs";

function teamRoleLabel(role: string): string {
  return role === "lead" ? "Lead" : "Member";
}

/** Team Members tab (spec §14): the roster with admin add/remove. */
export function TeamMembers({
  team,
  canManage,
}: {
  team: TeamRecord;
  canManage: boolean;
}) {
  const { workspace, members } = useWorkspace();
  const query = useTeamMembers(team.id);
  const removeMember = useRemoveTeamMember(team.id, workspace.id);

  const [addOpen, setAddOpen] = React.useState(false);
  const [removeTarget, setRemoveTarget] = React.useState<TeamMemberRecord | null>(null);

  const roster = React.useMemo(() => query.data ?? [], [query.data]);
  const rosterUserIds = React.useMemo(
    () => new Set(roster.map((member) => member.user_id)),
    [roster],
  );
  const addableMembers = React.useMemo(
    () => members.filter((member) => !rosterUserIds.has(member.user_id)),
    [members, rosterUserIds],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-medium text-foreground">Team members</h2>
          <p className="text-xs text-muted-foreground">
            {team.member_count} {team.member_count === 1 ? "person" : "people"} on this team
          </p>
        </div>
        <RoleGate
          allowed={canManage}
          reason="Only workspace owners and admins can manage team membership."
        >
          <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
            <UserPlus />
            Add member
          </Button>
        </RoleGate>
      </div>

      {query.isPending ? (
        <div className="space-y-2 rounded-lg border border-border bg-card p-4" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="size-7 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-1/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-5 w-14 rounded-md" />
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-lg border border-border bg-card">
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : roster.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No members yet."
          description="Add workspace members to this team to group their work."
          className="rounded-lg border border-border bg-card"
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <ul className="divide-y divide-border">
            {roster.map((member) => {
              const isLead = team.lead_id === member.user_id;
              return (
                <li
                  key={member.id}
                  className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/40"
                >
                  <UserAvatar user={member} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm text-foreground">
                        {member.name}
                      </span>
                      {isLead ? (
                        <Badge variant="secondary">
                          <Crown />
                          Lead
                        </Badge>
                      ) : null}
                    </div>
                    <p className="truncate text-2xs text-muted-foreground">
                      {member.email}
                    </p>
                  </div>
                  <Badge variant="muted">{teamRoleLabel(member.role)}</Badge>
                  <RoleGate
                    allowed={canManage}
                    reason="Only workspace owners and admins can manage team membership."
                  >
                    <IconButton
                      label={`Remove ${member.name} from the team`}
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
        </div>
      )}

      {addOpen ? (
        <AddMemberDialog
          teamId={team.id}
          workspaceId={workspace.id}
          members={addableMembers}
          open
          onOpenChange={setAddOpen}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`Remove ${removeTarget?.name ?? "member"} from the team?`}
        description="They stay in the workspace, but this team's context and work no longer apply to them."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (removeTarget) await removeMember.mutateAsync(removeTarget.id);
        }}
      />
    </div>
  );
}
