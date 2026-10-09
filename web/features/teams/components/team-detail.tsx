"use client";

import {
  ArrowLeft,
  Link2,
  MoreHorizontal,
  Pencil,
  Star,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { TeamGlyph } from "@/components/teams/team-glyph";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { isWorkspaceAdmin } from "@/features/settings/lib/roles";

import { useTeam, useTeamMembers } from "../hooks";
import { useFavoriteTeam } from "../hooks/use-favorite-team";
import { PillTabs, panelId, tabId } from "./pill-tabs";
import { EditTeamDialog } from "./team-dialogs";
import { TeamMembers } from "./team-members";
import { TeamOverview } from "./team-overview";
import { TeamRail } from "./team-rail";

type TeamTab = "overview" | "members";

const TABS: { value: TeamTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "members", label: "Members" },
];

const TAB_PREFIX = "team";

function TeamDetailSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 p-4 md:p-6">
      <div className="flex items-center gap-2">
        <Skeleton className="size-7 rounded-md" />
        <Skeleton className="size-6 rounded-md" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="ml-auto size-7 rounded-md" />
      </div>
      <div className="flex gap-1.5">
        <Skeleton className="h-7 w-24 rounded-full" />
        <Skeleton className="h-7 w-24 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="space-y-6">
          <div className="flex items-start gap-4">
            <Skeleton className="size-14 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-7 w-56" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
        <div className="hidden space-y-6 lg:block">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    </div>
  );
}

/** Team detail page (spec §14), restyled as a Linear-style team overview. */
export function TeamDetail({ teamId }: { teamId: string }) {
  const { workspace, members } = useWorkspace();
  const teamQuery = useTeam(teamId);
  const membersQuery = useTeamMembers(teamId);
  const canManage = isWorkspaceAdmin(workspace.role);
  const { isFavorite, toggle: toggleFavorite } = useFavoriteTeam(teamId);

  const [tab, setTab] = React.useState<TeamTab>("overview");
  const [editOpen, setEditOpen] = React.useState(false);

  const roster = React.useMemo(() => membersQuery.data ?? [], [membersQuery.data]);
  const lead = React.useMemo(() => {
    const leadId = teamQuery.data?.lead_id;
    if (!leadId) return null;
    return members.find((member) => member.user_id === leadId) ?? null;
  }, [members, teamQuery.data?.lead_id]);

  if (teamQuery.isPending) {
    return <TeamDetailSkeleton />;
  }

  if (teamQuery.isError || !teamQuery.data) {
    return (
      <div className="mx-auto w-full max-w-[1100px] p-4 md:p-6">
        <ErrorState error={teamQuery.error} onRetry={() => void teamQuery.refetch()} />
      </div>
    );
  }

  const team = teamQuery.data;
  const slug = workspace.slug;
  const rosterError = membersQuery.isError ? membersQuery.error : null;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Team link copied");
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 p-4 md:p-6">
      {/* Slim header: back, glyph, title, favorite, overflow */}
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" aria-label="Back to all teams" asChild>
          <Link href={`/w/${slug}/teams`}>
            <ArrowLeft />
          </Link>
        </Button>
        <TeamGlyph
          seed={team.id}
          label={team.key ?? team.name}
          className="size-6 rounded text-[10px]"
        />
        <h1 className="min-w-0 truncate text-[15px] font-semibold tracking-tight text-foreground">
          {team.name}
        </h1>
        {team.key ? (
          <span className="hidden shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground sm:inline-block">
            {team.key}
          </span>
        ) : null}
        <IconButton
          label={isFavorite ? "Remove team from favorites" : "Add team to favorites"}
          icon={<Star className={isFavorite ? "fill-current text-warning" : undefined} />}
          variant="ghost"
          size="icon-sm"
          aria-pressed={isFavorite}
          onClick={toggleFavorite}
        />
        <div className="ml-auto flex items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Team actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {canManage ? (
                <>
                  <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                    <Pencil />
                    Edit team
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setTab("members")}>
                    <UserPlus />
                    Manage members
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem onSelect={() => void copyLink()}>
                <Link2 />
                Copy link
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={`/w/${slug}/teams`}>
                  <ArrowLeft />
                  All teams
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Pill tabs */}
      <PillTabs
        tabs={TABS}
        value={tab}
        onValueChange={(value) => setTab(value as TeamTab)}
        idPrefix={TAB_PREFIX}
        aria-label="Team sections"
      />

      {/* Main column + right rail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div
          role="tabpanel"
          id={panelId(TAB_PREFIX, tab)}
          aria-labelledby={tabId(TAB_PREFIX, tab)}
          tabIndex={-1}
          className="min-w-0 outline-none"
        >
          {tab === "overview" ? (
            <TeamOverview
              team={team}
              lead={lead}
              roster={roster}
              rosterLoading={membersQuery.isPending}
              rosterError={rosterError}
              onRetryRoster={() => void membersQuery.refetch()}
              onViewMembers={() => setTab("members")}
            />
          ) : (
            <TeamMembers team={team} canManage={canManage} />
          )}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-4">
            <TeamRail
              team={team}
              lead={lead}
              roster={roster}
              rosterLoading={membersQuery.isPending}
              rosterError={rosterError}
              onRetryRoster={() => void membersQuery.refetch()}
            />
          </div>
        </aside>
      </div>

      {editOpen ? (
        <EditTeamDialog
          team={team}
          members={members}
          workspaceId={workspace.id}
          open
          onOpenChange={setEditOpen}
        />
      ) : null}
    </div>
  );
}
