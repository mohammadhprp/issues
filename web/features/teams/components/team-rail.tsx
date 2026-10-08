"use client";

import {
  BarChart3,
  FolderKanban,
  ListTodo,
  Settings2,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ErrorState } from "@/components/common/error-state";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Skeleton } from "@/components/ui/skeleton";
import type { Member } from "@/types";

import type { TeamMemberRecord, TeamRecord } from "../types";
import { MemberAvatarStack } from "./member-avatar-stack";

function RailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

interface TeamRailProps {
  team: TeamRecord;
  lead: Member | null;
  roster: TeamMemberRecord[];
  rosterLoading: boolean;
  rosterError: unknown;
  onRetryRoster: () => void;
}

/**
 * Right rail for the team page. Every "Go to" target is a real route in
 * `app/w/[workspaceSlug]`; there is no team-scoped issues/settings route, so we
 * link to the workspace equivalents instead of inventing dead links.
 */
export function TeamRail({
  team,
  lead,
  roster,
  rosterLoading,
  rosterError,
  onRetryRoster,
}: TeamRailProps) {
  const { workspace } = useWorkspace();
  const slug = workspace.slug;

  const goTo: { label: string; href: string; icon: LucideIcon }[] = [
    { label: "My work", href: `/w/${slug}/my-work`, icon: ListTodo },
    { label: "Projects", href: `/w/${slug}/projects`, icon: FolderKanban },
    { label: "Reports", href: `/w/${slug}/reports`, icon: BarChart3 },
    { label: "Teams settings", href: `/w/${slug}/settings?section=teams`, icon: Settings2 },
    { label: "All teams", href: `/w/${slug}/teams`, icon: UsersRound },
  ];

  return (
    <div className="flex flex-col gap-6">
      <RailSection title="Members">
        {rosterLoading ? (
          <div className="space-y-2" aria-busy="true">
            <div className="flex -space-x-1.5">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="size-7 rounded-full" />
              ))}
            </div>
            <Skeleton className="h-3 w-28" />
          </div>
        ) : rosterError ? (
          <ErrorState error={rosterError} onRetry={onRetryRoster} compact />
        ) : roster.length === 0 ? (
          <p className="text-xs text-muted-foreground">No members yet.</p>
        ) : (
          <>
            <MemberAvatarStack members={roster} size="sm" />
            <p className="text-xs text-muted-foreground">
              {team.member_count} {team.member_count === 1 ? "member" : "members"}
              {lead ? ` · Lead ${lead.name}` : " · No lead"}
            </p>
          </>
        )}
      </RailSection>

      <RailSection title="Go to">
        <nav aria-label="Team shortcuts" className="flex flex-col">
          {goTo.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </RailSection>
    </div>
  );
}
