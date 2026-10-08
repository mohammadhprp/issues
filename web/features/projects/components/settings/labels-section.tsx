"use client";

import { Archive, Pencil, Plus, Tag } from "lucide-react";
import * as React from "react";

import { Section } from "@/components/common/section";
import { useProject } from "@/components/providers/project-provider";
import { RoleGate } from "@/components/settings/role-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import {
  LABEL_COLOR_TOKENS,
  colorTokenValue,
} from "../../lib/project-utils";
import { useProjectPermissions } from "../../lib/roles";
import { useCreateLabel } from "../../hooks";

function CreateLabelDialog({
  open,
  onOpenChange,
  pending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  onSubmit: (input: { name: string; color: string; description?: string }) => void;
}) {
  const [name, setName] = React.useState("");
  const [color, setColor] = React.useState("blue");
  const [description, setDescription] = React.useState("");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>New label</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="label-name">Name</Label>
            <Input
              id="label-name"
              value={name}
              autoFocus
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex flex-wrap gap-1.5">
              {LABEL_COLOR_TOKENS.map((token) => (
                <button
                  key={token}
                  type="button"
                  aria-label={token}
                  aria-pressed={color === token}
                  onClick={() => setColor(token)}
                  className="size-7 rounded-md border border-border outline-none focus-visible:ring-2 focus-visible:ring-ring data-[selected=true]:ring-2 data-[selected=true]:ring-primary"
                  data-selected={color === token}
                  style={{ backgroundColor: colorTokenValue(token) }}
                />
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="label-description">Description</Label>
            <Textarea
              id="label-description"
              value={description}
              rows={2}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim() || pending}
            onClick={() =>
              onSubmit({ name: name.trim(), color, description: description.trim() || undefined })
            }
          >
            {pending ? "Creating…" : "Create label"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Labels: create (edit/archive arrive with a later API). */
export function LabelsSection() {
  const { project, labels } = useProject();
  const permissions = useProjectPermissions(project);
  const canManage = permissions.canManageProject;
  const create = useCreateLabel(project.id);
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Section
        title="Labels"
        description="Reusable tags for filtering and grouping issues."
        action={
          <RoleGate allowed={canManage} reason="Only project admins can manage labels.">
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus />
              New label
            </Button>
          </RoleGate>
        }
        flush
      >
        {labels.length === 0 ? (
          <EmptyState
            icon={Tag}
            size="sm"
            title="No labels yet"
            description="Create labels to categorise issues by area, team or risk."
            action={
              <RoleGate allowed={canManage} reason="Only project admins can manage labels.">
                <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
                  <Plus />
                  New label
                </Button>
              </RoleGate>
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {labels.map((label) => (
              <li key={label.id} className="flex items-center gap-3 px-4 py-2.5">
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: colorTokenValue(label.color) }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-foreground">{label.name}</span>
                  {label.description ? (
                    <span className="block truncate text-2xs text-muted-foreground">
                      {label.description}
                    </span>
                  ) : null}
                </span>
                <Badge variant="outline">{label.color}</Badge>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0} className="inline-flex cursor-not-allowed rounded-md">
                      <IconButton
                        label="Edit label"
                        icon={<Pencil />}
                        variant="ghost"
                        size="icon-sm"
                        disabled
                      />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    Editing labels isn&apos;t available in the API yet.
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0} className="inline-flex cursor-not-allowed rounded-md">
                      <IconButton
                        label="Archive label"
                        icon={<Archive />}
                        variant="ghost"
                        size="icon-sm"
                        disabled
                      />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    Archiving labels isn&apos;t available in the API yet.
                  </TooltipContent>
                </Tooltip>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {open ? (
        <CreateLabelDialog
          open
          onOpenChange={setOpen}
          pending={create.isPending}
          onSubmit={(input) => create.mutate(input, { onSuccess: () => setOpen(false) })}
        />
      ) : null}
    </>
  );
}
