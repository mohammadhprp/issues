"use client";

import { ExternalLink, FolderKanban, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Section } from "@/components/common/section";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { ProjectGlyph } from "@/components/shell/workspace-sidebar";
import { RoleGate } from "@/components/settings/role-gate";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { CreateProjectDialog } from "@/features/projects";
import { useDeleteProject } from "@/features/projects/hooks";
import type { Project } from "@/types";

import { isWorkspaceAdmin } from "../lib/roles";

function ProjectRow({
  project,
  workspaceId,
  slug,
  canManage,
}: {
  project: Project;
  workspaceId: string;
  slug: string;
  canManage: boolean;
}) {
  const remove = useDeleteProject(project.id, workspaceId);
  const [confirm, setConfirm] = React.useState(false);

  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <ProjectGlyph project={project} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm text-foreground">{project.name}</span>
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
            {project.key}
          </span>
        </div>
        <p className="truncate text-2xs text-muted-foreground">
          {project.issue_count} issues · {project.status}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Open ${project.name}`}
        asChild
      >
        <Link href={`/w/${slug}/projects/${project.key}/overview`}>
          <ExternalLink />
        </Link>
      </Button>
      <RoleGate
        allowed={canManage}
        reason="Only workspace owners and admins can delete projects."
      >
        <IconButton
          label={`Delete ${project.name}`}
          icon={<Trash2 />}
          variant="ghost"
          size="icon-sm"
          onClick={() => setConfirm(true)}
        />
      </RoleGate>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete ${project.name}?`}
        description="The project is archived and removed from the workspace."
        confirmLabel="Delete project"
        destructive
        onConfirm={async () => {
          await remove.mutateAsync();
        }}
      />
    </li>
  );
}

/** Workspace settings → Projects (spec §48). */
export function ProjectsSettingsSection() {
  const { workspace, projects } = useWorkspace();
  const canManage = isWorkspaceAdmin(workspace.role);
  const [createOpen, setCreateOpen] = React.useState(false);

  return (
    <>
      <Section
        title="Projects"
        description={`${projects.length} project${projects.length === 1 ? "" : "s"} in this workspace.`}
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
        flush
      >
        {projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            size="sm"
            title="No projects yet"
            description="Create the first project for this workspace."
          />
        ) : (
          <ul className="divide-y divide-border">
            {projects.map((project) => (
              <ProjectRow
                key={project.id}
                project={project}
                workspaceId={workspace.id}
                slug={workspace.slug}
                canManage={canManage}
              />
            ))}
          </ul>
        )}
      </Section>

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}
