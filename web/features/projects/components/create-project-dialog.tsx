"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { useWorkspace } from "@/components/providers/workspace-provider";
import { AssigneePicker } from "@/components/domain/assignee-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { useCreateProject } from "../hooks";
import { isValidProjectKey, normalizeProjectKey, suggestProjectKey } from "../lib/project-utils";

export interface CreateProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Create a project with key validation (spec §47). */
export function CreateProjectDialog({ open, onOpenChange }: CreateProjectDialogProps) {
  const { workspace, members } = useWorkspace();
  const create = useCreateProject(workspace.id);
  const router = useRouter();

  const [name, setName] = React.useState("");
  const [key, setKey] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [icon, setIcon] = React.useState("");
  const [leadId, setLeadId] = React.useState<string | null>(null);
  const [poId, setPoId] = React.useState<string | null>(null);
  const keyEdited = React.useRef(false);

  function reset() {
    setName("");
    setKey("");
    setDescription("");
    setIcon("");
    setLeadId(null);
    setPoId(null);
    keyEdited.current = false;
  }

  const nameValid = name.trim().length > 0;
  const keyValid = isValidProjectKey(key);

  function submit() {
    if (!nameValid || !keyValid) return;
    create.mutate(
      {
        name: name.trim(),
        key: normalizeProjectKey(key),
        description: description.trim() || undefined,
        icon: icon.trim() || undefined,
        lead_id: leadId ?? undefined,
        product_owner_id: poId ?? undefined,
      },
      {
        onSuccess: (project) => {
          reset();
          onOpenChange(false);
          router.push(`/w/${workspace.slug}/projects/${project.key}/overview`);
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Create a project</DialogTitle>
          <DialogDescription>
            Projects hold issues, sprints, epics and their own workflow.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_130px] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="project-name">Name</Label>
              <Input
                id="project-name"
                value={name}
                autoFocus
                placeholder="Engineering"
                aria-invalid={!nameValid && name.length > 0}
                onChange={(event) => {
                  const next = event.target.value;
                  setName(next);
                  if (!keyEdited.current) setKey(suggestProjectKey(next));
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="project-key">Key</Label>
              <Input
                id="project-key"
                value={key}
                placeholder="ENG"
                maxLength={10}
                aria-invalid={!keyValid}
                className={cn("font-mono uppercase")}
                onChange={(event) => {
                  keyEdited.current = true;
                  setKey(event.target.value.toUpperCase());
                }}
              />
              <p className={cn("text-2xs", keyValid ? "text-muted-foreground" : "text-destructive")}>
                2–10 letters or digits
              </p>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-description">Description</Label>
            <Textarea
              id="project-description"
              value={description}
              rows={2}
              placeholder="What is this project about?"
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-icon">Icon</Label>
            <Input
              id="project-icon"
              value={icon}
              maxLength={4}
              placeholder="🚀"
              onChange={(event) => setIcon(event.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Project lead</Label>
              <AssigneePicker members={members} value={leadId} onChange={setLeadId} placeholder="No lead" />
            </div>
            <div className="space-y-1.5">
              <Label>Product owner</Label>
              <AssigneePicker members={members} value={poId} onChange={setPoId} placeholder="No owner" />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!nameValid || !keyValid || create.isPending} onClick={submit}>
            {create.isPending ? "Creating…" : "Create project"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
