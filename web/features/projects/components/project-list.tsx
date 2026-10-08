"use client";

import { FolderKanban, Plus, Search, Star } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { PageHeader } from "@/components/common/page-header";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { UserAvatar } from "@/components/domain/user-avatar";
import { ProjectGlyph } from "@/components/shell/workspace-sidebar";
import { RoleGate } from "@/components/settings/role-gate";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { isWorkspaceAdmin } from "@/features/settings/lib/roles";
import { useMounted } from "@/lib/hooks/use-mounted";
import { cn } from "@/lib/utils";
import type { Member, Project } from "@/types";

import {
  getFavoriteProjects,
  getRecentProjects,
  recordRecentProject,
  sortProjects,
  toggleFavoriteProject,
} from "../lib/project-utils";
import { CreateProjectDialog } from "./create-project-dialog";

function ProjectRow({
  project,
  slug,
  lead,
  favorite,
  onToggleFavorite,
  onOpen,
}: {
  project: Project;
  slug: string;
  lead: Member | null;
  favorite: boolean;
  onToggleFavorite: () => void;
  onOpen: () => void;
}) {
  return (
    <div className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50">
      <ProjectGlyph project={project} className="size-7 text-[10px]" />
      <Link
        href={`/w/${slug}/projects/${project.key}/overview`}
        onClick={onOpen}
        className="min-w-0 flex-1 focus-visible:outline-none"
      >
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{project.name}</span>
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
            {project.key}
          </span>
          {project.status !== "active" ? (
            <span className="text-2xs text-muted-foreground">{project.status}</span>
          ) : null}
        </div>
        <p className="truncate text-2xs text-muted-foreground">
          {project.description || "No description"}
        </p>
      </Link>
      <span className="hidden w-24 shrink-0 text-right text-2xs tabular-nums text-muted-foreground sm:block">
        {project.issue_count} issues
      </span>
      <div className="hidden w-36 items-center gap-2 md:flex">
        {lead ? (
          <>
            <UserAvatar user={lead} size="sm" showTooltip={false} />
            <span className="truncate text-xs text-muted-foreground">{lead.name}</span>
          </>
        ) : (
          <span className="text-2xs text-muted-foreground">No lead</span>
        )}
      </div>
      <IconButton
        label={favorite ? "Remove from favorites" : "Add to favorites"}
        icon={<Star className={cn(favorite && "fill-current text-warning")} />}
        variant="ghost"
        size="icon-sm"
        aria-pressed={favorite}
        onClick={onToggleFavorite}
      />
    </div>
  );
}

/** Workspace project list (search, favorites/recent, create). */
export function ProjectList() {
  const { workspace, members, projects } = useWorkspace();
  const canManage = isWorkspaceAdmin(workspace.role);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [createOpen, setCreateOpen] = React.useState(
    () => searchParams.get("new") === "1",
  );
  const [query, setQuery] = React.useState("");

  // Deep link from the command palette / empty states: `/projects?new=1` opens
  // the create dialog, then strips the flag so refresh/back stays clean.
  React.useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("new");
    const next = params.toString();
    router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
  }, [searchParams, router, pathname]);

  // Favorites/recent live in localStorage. They are read only after mount so the
  // server and first client render stay identical (no hydration mismatch).
  const mounted = useMounted();
  const [favoritesOverride, setFavoritesOverride] = React.useState<string[] | null>(null);
  const favorites = mounted
    ? favoritesOverride ?? getFavoriteProjects(workspace.id)
    : [];
  const recent = mounted ? getRecentProjects(workspace.id) : [];

  const toggleFavorite = React.useCallback(
    (projectId: string) => {
      setFavoritesOverride(toggleFavoriteProject(workspace.id, projectId));
    },
    [workspace.id],
  );

  const leadOf = (leadId: string | null) =>
    leadId ? members.find((member) => member.user_id === leadId) ?? null : null;

  const filtered = sortProjects(projects, query, favorites, recent);

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 p-4 md:p-6">
      <PageHeader
        title="Projects"
        description={`${projects.length} project${projects.length === 1 ? "" : "s"} in ${workspace.name}.`}
        actions={
          <RoleGate
            allowed={canManage}
            reason="Only workspace owners and admins can create projects."
          >
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus />
              New project
            </Button>
          </RoleGate>
        }
      >
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects by name or key…"
            aria-label="Search projects"
            className="pl-8"
          />
        </div>
      </PageHeader>

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        {projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            description="Create your first project to start tracking issues, sprints and epics."
            action={
              <RoleGate
                allowed={canManage}
                reason="Only workspace owners and admins can create projects."
              >
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus />
                  New project
                </Button>
              </RoleGate>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No projects match your search"
            description="Try a different name or key."
          />
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((project) => (
              <ProjectRow
                key={project.id}
                project={project}
                slug={workspace.slug}
                lead={leadOf(project.lead_id)}
                favorite={favorites.includes(project.id)}
                onToggleFavorite={() => toggleFavorite(project.id)}
                onOpen={() => recordRecentProject(workspace.id, project.id)}
              />
            ))}
          </div>
        )}
      </section>

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
