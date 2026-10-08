"use client";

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
import { normalizeProjectKey } from "@/features/projects/lib/project-utils";

import { useCreateTeam } from "../hooks";

export interface CreateTeamDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function suggestKey(name: string): string {
  const derived = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 10);
  return derived.length >= 2 ? derived : "";
}

/** Create a workspace team (spec §14). */
export function CreateTeamDialog({ open, onOpenChange }: CreateTeamDialogProps) {
  const { workspace, members } = useWorkspace();
  const create = useCreateTeam(workspace.id);

  const [name, setName] = React.useState("");
  const [key, setKey] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [icon, setIcon] = React.useState("");
  const [leadId, setLeadId] = React.useState<string | null>(null);
  const keyEdited = React.useRef(false);

  function reset() {
    setName("");
    setKey("");
    setDescription("");
    setIcon("");
    setLeadId(null);
    keyEdited.current = false;
  }

  const keyValid = key.length === 0 || /^[A-Z0-9]{2,10}$/.test(normalizeProjectKey(key));
  const nameValid = name.trim().length > 0;

  function submit() {
    if (!nameValid || !keyValid) return;
    create.mutate(
      {
        name: name.trim(),
        key: key ? normalizeProjectKey(key) : undefined,
        description: description.trim() || undefined,
        icon: icon.trim() || undefined,
        lead_id: leadId ?? undefined,
      },
      {
        onSuccess: () => {
          reset();
          onOpenChange(false);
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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create a team</DialogTitle>
          <DialogDescription>
            Teams group people so assigning and filtering work is faster.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="team-name">Name</Label>
              <Input
                id="team-name"
                value={name}
                autoFocus
                placeholder="Engineering"
                aria-invalid={!nameValid}
                onChange={(event) => {
                  const next = event.target.value;
                  setName(next);
                  if (!keyEdited.current) setKey(suggestKey(next));
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="team-key">Key</Label>
              <Input
                id="team-key"
                value={key}
                placeholder="ENG"
                maxLength={10}
                aria-invalid={!keyValid}
                onChange={(event) => {
                  keyEdited.current = true;
                  setKey(event.target.value.toUpperCase());
                }}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-description">Description</Label>
            <Textarea
              id="team-description"
              value={description}
              rows={2}
              placeholder="What does this team own?"
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-icon">Icon</Label>
            <Input
              id="team-icon"
              value={icon}
              maxLength={4}
              placeholder="🛠"
              onChange={(event) => setIcon(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Team lead</Label>
            <AssigneePicker
              members={members}
              value={leadId}
              onChange={setLeadId}
              placeholder="No lead"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!nameValid || !keyValid || create.isPending} onClick={submit}>
            {create.isPending ? "Creating…" : "Create team"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
