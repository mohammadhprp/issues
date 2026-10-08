"use client";

import { ArrowRight, Plus, Users } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { UserAvatar } from "@/components/domain/user-avatar";
import { RoleGate } from "@/components/settings/role-gate";
import { TeamGlyph } from "@/components/teams/team-glyph";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { isWorkspaceAdmin } from "@/features/settings/lib/roles";
import type { Member } from "@/types";

import { useTeams } from "../hooks";
import type { TeamRecord } from "../types";
import { CreateTeamDialog } from "./create-team-dialog";

function leadOf(members: Member[], leadId: string | null): Member | null {
  if (!leadId) return null;
  return members.find((member) => member.user_id === leadId) ?? null;
}

function TeamRow({ team, slug, lead }: { team: TeamRecord; slug: string; lead: Member | null }) {
  return (
    <Link
      href={`/w/${slug}/teams/${team.id}`}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60"
    >
      <TeamGlyph seed={team.id} label={team.key ?? team.name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{team.name}</span>
          {team.key ? (
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
              {team.key}
            </span>
          ) : null}
        </div>
        <p className="truncate text-2xs text-muted-foreground">
          {team.description || "No description"}
        </p>
      </div>
      <div className="hidden items-center gap-2 sm:flex">
        <Users className="size-3.5 text-muted-foreground" />
        <span className="text-2xs text-muted-foreground">{team.member_count}</span>
      </div>
      <div className="hidden w-40 items-center gap-2 md:flex">
        {lead ? (
          <>
            <UserAvatar user={lead} size="sm" />
            <span className="truncate text-xs text-muted-foreground">{lead.name}</span>
          </>
        ) : (
          <span className="text-2xs text-muted-foreground">No lead</span>
        )}
      </div>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/** Teams list (spec §14). */
export function TeamsView() {
  const { workspace, members } = useWorkspace();
  const query = useTeams(workspace.id);
  const [createOpen, setCreateOpen] = React.useState(false);
  const canManage = isWorkspaceAdmin(workspace.role);
  const teams = query.data ?? [];

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 p-4 md:p-6">
      <PageHeader
        title="Teams"
        description={`${teams.length} team${teams.length === 1 ? "" : "s"} in ${workspace.name}.`}
        actions={
          <RoleGate
            allowed={canManage}
            reason="Only workspace owners and admins can create teams."
          >
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus />
              New team
            </Button>
          </RoleGate>
        }
      />

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        {query.isPending ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="size-7 rounded-md" />
                <Skeleton className="h-3.5 flex-1" />
                <Skeleton className="h-3.5 w-16" />
              </div>
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : teams.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No teams yet"
            description="Create a team to group people and make assigning work faster."
            action={
              <RoleGate
                allowed={canManage}
                reason="Only workspace owners and admins can create teams."
              >
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus />
                  New team
                </Button>
              </RoleGate>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {teams.map((team) => (
              <TeamRow
                key={team.id}
                team={team}
                slug={workspace.slug}
                lead={leadOf(members, team.lead_id)}
              />
            ))}
          </div>
        )}
      </section>

      <CreateTeamDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
