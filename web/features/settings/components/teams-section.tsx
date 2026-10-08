"use client";

import { ArrowRight, Plus, Users } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { RoleGate } from "@/components/settings/role-gate";
import { TeamGlyph } from "@/components/teams/team-glyph";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateTeamDialog } from "@/features/teams";
import { useTeams } from "@/features/teams/hooks";

import { isWorkspaceAdmin } from "../lib/roles";

/** Workspace settings → Teams (spec §48). */
export function TeamsSettingsSection() {
  const { workspace } = useWorkspace();
  const query = useTeams(workspace.id);
  const [createOpen, setCreateOpen] = React.useState(false);
  const canManage = isWorkspaceAdmin(workspace.role);
  const teams = query.data ?? [];

  return (
    <>
      <Section
        title="Teams"
        description={`${teams.length} team${teams.length === 1 ? "" : "s"}.`}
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
        flush
      >
        {query.isPending ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-8 w-full" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
        ) : teams.length === 0 ? (
          <EmptyState
            icon={Users}
            size="sm"
            title="No teams yet"
            description="Group people into teams to make assigning work faster."
          />
        ) : (
          <ul className="divide-y divide-border">
            {teams.map((team) => (
              <li key={team.id}>
                <Link
                  href={`/w/${workspace.slug}/teams/${team.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60"
                >
                  <TeamGlyph seed={team.id} label={team.key ?? team.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-foreground">{team.name}</span>
                    <span className="block truncate text-2xs text-muted-foreground">
                      {team.member_count} member{team.member_count === 1 ? "" : "s"}
                    </span>
                  </span>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <CreateTeamDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}
