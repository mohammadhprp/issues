"use client";

import * as React from "react";

import { Section } from "@/components/common/section";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { RoleGate } from "@/components/settings/role-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isWorkspaceAdmin } from "@/features/settings/lib/roles";
import type { Workspace } from "@/types";

import { useUpdateWorkspace } from "../hooks";
import { DeleteWorkspaceSection } from "./delete-workspace-section";

/**
 * The form is keyed by `workspace.updated_at` so a saved workspace remounts it
 * with fresh values, instead of syncing props into state with an effect.
 */
function GeneralForm({ workspace }: { workspace: Workspace }) {
  const update = useUpdateWorkspace(workspace.id);
  const canManage = isWorkspaceAdmin(workspace.role);

  const [name, setName] = React.useState(workspace.name);
  const [slug, setSlug] = React.useState(workspace.slug);
  const [description, setDescription] = React.useState(workspace.description ?? "");
  const [icon, setIcon] = React.useState(workspace.icon ?? "");

  const dirty =
    name !== workspace.name ||
    slug !== workspace.slug ||
    description !== (workspace.description ?? "") ||
    icon !== (workspace.icon ?? "");

  const slugValid = /^[a-z0-9-]{2,}$/.test(slug.trim());
  const nameValid = name.trim().length > 0;

  return (
    <Section
      title="General"
      description="Basic identity for this workspace."
      action={
        <RoleGate
          allowed={canManage}
          reason="Only workspace owners and admins can change these settings."
        >
          <Button
            size="sm"
            disabled={!dirty || !nameValid || !slugValid || update.isPending}
            onClick={() =>
              update.mutate({
                name: name.trim(),
                slug: slug.trim(),
                description: description.trim(),
                icon: icon.trim(),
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
          <Label htmlFor="ws-name">Name</Label>
          <Input
            id="ws-name"
            value={name}
            disabled={!canManage}
            aria-invalid={!nameValid}
            onChange={(event) => setName(event.target.value)}
          />
          {!nameValid ? (
            <p className="text-2xs text-destructive">A name is required.</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ws-icon">Icon</Label>
          <Input
            id="ws-icon"
            value={icon}
            disabled={!canManage}
            maxLength={4}
            placeholder="🚀"
            onChange={(event) => setIcon(event.target.value)}
          />
          <p className="text-2xs text-muted-foreground">
            A short emoji shown next to the workspace name.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ws-slug">Slug</Label>
          <Input
            id="ws-slug"
            value={slug}
            disabled={!canManage}
            aria-invalid={!slugValid}
            onChange={(event) => setSlug(event.target.value.toLowerCase())}
          />
          <p className="text-2xs text-muted-foreground">
            Used in URLs: <span className="font-mono">/w/{slug || "…"}</span>. Changing
            it breaks existing links.
          </p>
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="ws-description">Description</Label>
          <Textarea
            id="ws-description"
            value={description}
            disabled={!canManage}
            rows={3}
            placeholder="What is this workspace for?"
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
      </div>
    </Section>
  );
}

/** Workspace General settings (spec §48). */
export function GeneralSection() {
  const { workspace } = useWorkspace();
  return (
    <div className="flex flex-col gap-5">
      <GeneralForm key={workspace.updated_at} workspace={workspace} />
      <DeleteWorkspaceSection workspace={workspace} />
    </div>
  );
}
