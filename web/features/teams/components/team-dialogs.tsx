"use client";

import * as React from "react";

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { normalizeProjectKey } from "@/features/projects/lib/project-utils";
import type { Member } from "@/types";

import { useAddTeamMember, useUpdateTeam } from "../hooks";
import type { TeamRecord } from "../types";

export function EditTeamDialog({
  team,
  members,
  workspaceId,
  open,
  onOpenChange,
}: {
  team: TeamRecord;
  members: Member[];
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateTeam(team.id, workspaceId);
  const [name, setName] = React.useState(team.name);
  const [key, setKey] = React.useState(team.key ?? "");
  const [description, setDescription] = React.useState(team.description ?? "");
  const [icon, setIcon] = React.useState(team.icon ?? "");
  const [leadId, setLeadId] = React.useState<string | null>(team.lead_id);

  const keyValid = key.length === 0 || /^[A-Z0-9]{2,10}$/.test(normalizeProjectKey(key));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit team</DialogTitle>
          <DialogDescription>Update the team identity and lead.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-team-name">Name</Label>
              <Input
                id="edit-team-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-team-key">Key</Label>
              <Input
                id="edit-team-key"
                value={key}
                maxLength={10}
                aria-invalid={!keyValid}
                onChange={(event) => setKey(event.target.value.toUpperCase())}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-team-description">Description</Label>
            <Textarea
              id="edit-team-description"
              value={description}
              rows={2}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-team-icon">Icon</Label>
            <Input
              id="edit-team-icon"
              value={icon}
              maxLength={4}
              onChange={(event) => setIcon(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Team lead</Label>
            <AssigneePicker members={members} value={leadId} onChange={setLeadId} placeholder="No lead" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim() || !keyValid || update.isPending}
            onClick={() =>
              update.mutate(
                {
                  name: name.trim(),
                  key: key || "",
                  description,
                  icon,
                  lead_id: leadId ?? "",
                },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {update.isPending ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AddMemberDialog({
  teamId,
  workspaceId,
  members,
  open,
  onOpenChange,
}: {
  teamId: string;
  workspaceId: string;
  members: Member[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const add = useAddTeamMember(teamId, workspaceId);
  const [userId, setUserId] = React.useState<string | null>(null);
  const [role, setRole] = React.useState("member");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add team member</DialogTitle>
          <DialogDescription>Choose a workspace member to add to this team.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Person</Label>
            {members.length === 0 ? (
              <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Everyone in this workspace is already on the team.
              </p>
            ) : (
              <AssigneePicker
                members={members}
                value={userId}
                onChange={setUserId}
                placeholder="Select a person"
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-member-role">Role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="team-member-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="member">Member</SelectItem>
                <SelectItem value="lead">Lead</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!userId || add.isPending}
            onClick={() =>
              add.mutate(
                { user_id: userId as string, role },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {add.isPending ? "Adding…" : "Add member"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
