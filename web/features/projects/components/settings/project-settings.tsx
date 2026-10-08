"use client";

import {
  Bell,
  GitBranch,
  ListChecks,
  Settings2,
  Tags,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";

import { Section } from "@/components/common/section";
import { useProject } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { AssigneePicker } from "@/components/domain/assignee-picker";
import { IconPicker } from "@/components/domain/icon-picker";
import { RoleGate } from "@/components/settings/role-gate";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { NotificationPreferences } from "@/features/settings/components/notification-preferences";

import { useDeleteProject, useUpdateProject } from "../../hooks";
import { isValidProjectKey, normalizeProjectKey } from "../../lib/project-utils";
import { useProjectPermissions } from "../../lib/roles";
import { IntegrationsSection } from "./integrations-section";
import { LabelsSection } from "./labels-section";
import { ProjectMembersSection } from "./members-section";
import { WorkflowSection } from "./workflow-section";

interface TabDef {
  id: string;
  label: string;
  icon: LucideIcon;
}

const TABS: TabDef[] = [
  { id: "general", label: "General", icon: Settings2 },
  { id: "workflow", label: "Workflow", icon: ListChecks },
  { id: "labels", label: "Labels", icon: Tags },
  { id: "members", label: "Members", icon: Users },
  { id: "integrations", label: "Integrations", icon: GitBranch },
  { id: "notifications", label: "Notifications", icon: Bell },
];

function GeneralForm() {
  const { project } = useProject();
  const { workspace, members } = useWorkspace();
  const permissions = useProjectPermissions(project);
  const update = useUpdateProject(project.id, workspace.id);
  const remove = useDeleteProject(project.id, workspace.id);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const [name, setName] = React.useState(project.name);
  const [key, setKey] = React.useState(project.key);
  const [description, setDescription] = React.useState(project.description ?? "");
  const [icon, setIcon] = React.useState(project.icon ?? "");
  const [leadId, setLeadId] = React.useState<string | null>(project.lead_id);
  const [poId, setPoId] = React.useState<string | null>(project.product_owner_id);
  const [pmId, setPmId] = React.useState<string | null>(project.project_manager_id);

  const canManage = permissions.canManageProject;
  const keyValid = isValidProjectKey(key);
  const nameValid = name.trim().length > 0;
  const dirty =
    name !== project.name ||
    key !== project.key ||
    description !== (project.description ?? "") ||
    icon !== (project.icon ?? "") ||
    leadId !== project.lead_id ||
    poId !== project.product_owner_id ||
    pmId !== project.project_manager_id;

  return (
    <>
      <Section
        title="General"
        description="Project identity and ownership."
        action={
          <RoleGate
            allowed={canManage}
            reason="Only project admins can change project settings."
          >
            <Button
              size="sm"
              disabled={!dirty || !nameValid || !keyValid || update.isPending}
              onClick={() =>
                update.mutate({
                  name: name.trim(),
                  key: normalizeProjectKey(key),
                  description: description.trim(),
                  icon: icon.trim(),
                  lead_id: leadId ?? "",
                  product_owner_id: poId ?? "",
                  project_manager_id: pmId ?? "",
                })
              }
            >
              {update.isPending ? "Saving…" : "Save changes"}
            </Button>
          </RoleGate>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Name</Label>
            <Input
              id="p-name"
              value={name}
              disabled={!canManage}
              aria-invalid={!nameValid}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-key">Key</Label>
            <Input
              id="p-key"
              value={key}
              disabled={!canManage}
              maxLength={10}
              aria-invalid={!keyValid}
              className="font-mono uppercase"
              onChange={(event) => setKey(event.target.value.toUpperCase())}
            />
            <p className={cn("text-2xs", keyValid ? "text-muted-foreground" : "text-destructive")}>
              2–10 letters or digits. Used in issue keys.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-icon">Icon</Label>
            <div className="flex items-center gap-2">
              <IconPicker
                id="p-icon"
                label="Project icon"
                value={icon}
                disabled={!canManage}
                onChange={setIcon}
              />
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-md border border-dashed border-border bg-muted text-base"
              >
                {icon.trim() ? icon : <span className="text-muted-foreground">—</span>}
              </span>
            </div>
            <p className="text-2xs text-muted-foreground">
              Pick an emoji or paste any glyph. Shown beside the project name.
            </p>
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="p-description">Description</Label>
            <Textarea
              id="p-description"
              value={description}
              disabled={!canManage}
              rows={3}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Project lead</Label>
            <AssigneePicker
              members={members}
              value={leadId}
              onChange={setLeadId}
              disabled={!canManage}
              placeholder="No lead"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Product owner</Label>
            <AssigneePicker
              members={members}
              value={poId}
              onChange={setPoId}
              disabled={!canManage}
              placeholder="No owner"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Project manager</Label>
            <AssigneePicker
              members={members}
              value={pmId}
              onChange={setPmId}
              disabled={!canManage}
              placeholder="No manager"
            />
          </div>
        </div>
      </Section>

      <Section
        title="Danger zone"
        description="Deleting a project archives it and removes it from lists."
      >
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            This cannot be undone from the UI.
          </p>
          <RoleGate
            allowed={canManage}
            reason="Only project admins can delete a project."
          >
            <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 />
              Delete project
            </Button>
          </RoleGate>
        </div>
      </Section>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${project.name}?`}
        description="The project is archived and removed from the workspace. This cannot be undone from the UI."
        confirmLabel="Delete project"
        destructive
        onConfirm={async () => {
          await remove.mutateAsync();
        }}
      />
    </>
  );
}

/** Keyed by `project.updated_at` so a save remounts the form with fresh values. */
function GeneralSection() {
  const { project } = useProject();
  return <GeneralForm key={project.updated_at} />;
}

/** Project Settings (spec §47): tabbed, role-gated, URL-driven. */
export function ProjectSettings() {
  const { project } = useProject();
  const { workspace } = useWorkspace();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const active = TABS.some((tab) => tab.id === tabParam) ? (tabParam as string) : "general";

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          {project.name} settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Configure the workflow, labels, members and integrations for this project.
        </p>
      </div>

      <div className="flex flex-wrap gap-0.5 border-b border-border">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === active;
          return (
            <Link
              key={tab.id}
              href={`/w/${workspace.slug}/projects/${project.key}/settings?tab=${tab.id}`}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors",
                isActive
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {tab.label}
            </Link>
          );
        })}
      </div>

      <div className="flex flex-col gap-5">
        {active === "general" ? <GeneralSection /> : null}
        {active === "workflow" ? <WorkflowSection /> : null}
        {active === "labels" ? <LabelsSection /> : null}
        {active === "members" ? <ProjectMembersSection /> : null}
        {active === "integrations" ? <IntegrationsSection /> : null}
        {active === "notifications" ? (
          <Section
            title="Notifications"
            description="Your personal defaults for this workspace."
          >
            <p className="mb-3 text-xs text-muted-foreground">
              Project-level notification defaults aren&apos;t configurable through the API
              yet. These are your personal preferences and apply across all projects.
            </p>
            <NotificationPreferences embedded />
          </Section>
        ) : null}
      </div>
    </div>
  );
}
