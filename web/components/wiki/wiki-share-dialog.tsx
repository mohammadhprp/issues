"use client";

import { Globe, Lock, Plus, ShieldCheck, UserRound, Users, X } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { ID, Member } from "@/types";

import type { WikiShare, WikiShareAccess, WikiVisibility } from "@/features/wiki/api";
import {
  useCreateWikiShare,
  useDeleteWikiShare,
  useWikiShares,
  useWikiTeams,
} from "@/features/wiki/hooks";

export interface WikiShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pageId: ID | null;
  pageTitle: string;
  visibility: WikiVisibility;
  canManage: boolean;
  workspaceId: ID;
  workspaceName: string;
  currentUserId: ID | null;
  members: Member[];
  onVisibilityChange: (visibility: WikiVisibility) => void;
  visibilityPending?: boolean;
}

const VISIBILITY_OPTIONS: Array<{
  value: WikiVisibility;
  label: string;
  icon: typeof Globe;
}> = [
  { value: "workspace", label: "Workspace", icon: Globe },
  { value: "private", label: "Private", icon: Lock },
  { value: "team", label: "Team", icon: Users },
  { value: "users", label: "Specific people", icon: UserRound },
];

function accessCaption(
  visibility: WikiVisibility,
  workspaceName: string,
): string {
  switch (visibility) {
    case "workspace":
      return `Everyone in ${workspaceName} can view this page.`;
    case "private":
      return "Only you can view this page.";
    case "team":
      return "Members of the teams listed below can view this page.";
    case "users":
      return "Only the people listed below can view this page.";
    default:
      return "";
  }
}

function AccessToggle({
  value,
  disabled,
  onChange,
  label,
}: {
  value: WikiShareAccess;
  disabled?: boolean;
  onChange: (access: WikiShareAccess) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex h-7 items-center rounded-md border border-border p-0.5"
    >
      {(["view", "edit"] as const).map((access) => (
        <button
          key={access}
          type="button"
          disabled={disabled}
          aria-pressed={value === access}
          onClick={() => onChange(access)}
          className={cn(
            "flex h-6 items-center rounded px-1.5 text-2xs font-medium capitalize transition-colors",
            value === access
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:text-foreground",
            disabled && "cursor-not-allowed opacity-60",
          )}
        >
          {access}
        </button>
      ))}
    </div>
  );
}

function ShareRow({
  share,
  disabled,
  busy,
  onAccessChange,
  onRemove,
}: {
  share: WikiShare;
  disabled: boolean;
  busy: boolean;
  onAccessChange: (access: WikiShareAccess) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {share.subject_type === "team" ? (
          <Users className="size-3.5" />
        ) : (
          <UserRound className="size-3.5" />
        )}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
        {share.subject_name}
      </span>
      <AccessToggle
        value={share.access}
        disabled={disabled || busy}
        label={`Access for ${share.subject_name}`}
        onChange={onAccessChange}
      />
      <button
        type="button"
        disabled={disabled || busy}
        aria-label={`Remove access for ${share.subject_name}`}
        onClick={onRemove}
        className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}

/** Sharing dialog: visibility mode plus explicit user/team shares. */
function WikiShareDialog({
  open,
  onOpenChange,
  pageId,
  pageTitle,
  visibility,
  canManage,
  workspaceId,
  workspaceName,
  currentUserId,
  members,
  onVisibilityChange,
  visibilityPending = false,
}: WikiShareDialogProps) {
  const needsShares = visibility === "team" || visibility === "users";
  const sharesQuery = useWikiShares(pageId, open && needsShares);
  const teamsQuery = useWikiTeams(workspaceId, open && needsShares);
  const createShare = useCreateWikiShare(pageId);
  const deleteShare = useDeleteWikiShare(pageId);

  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [newAccess, setNewAccess] = React.useState<WikiShareAccess>("view");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const shares = React.useMemo(() => sharesQuery.data ?? [], [sharesQuery.data]);
  const teams = React.useMemo(() => teamsQuery.data ?? [], [teamsQuery.data]);
  const disabled = !canManage;

  const sharedSubjects = React.useMemo(
    () => new Set(shares.map((share) => `${share.subject_type}:${share.subject_id}`)),
    [shares],
  );

  const candidates = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    const people = members
      .filter((member) => member.status === "active" && member.user_id !== currentUserId)
      .filter((member) => !sharedSubjects.has(`user:${member.user_id}`))
      .filter(
        (member) =>
          !needle ||
          member.name.toLowerCase().includes(needle) ||
          member.email.toLowerCase().includes(needle),
      )
      .map((member) => ({
        key: `user:${member.user_id}`,
        subjectType: "user" as const,
        subjectId: member.user_id,
        name: member.name,
        hint: member.email,
      }));
    const teamOptions = teams
      .filter((team) => !sharedSubjects.has(`team:${team.id}`))
      .filter((team) => !needle || team.name.toLowerCase().includes(needle))
      .map((team) => ({
        key: `team:${team.id}`,
        subjectType: "team" as const,
        subjectId: team.id,
        name: team.name,
        hint: team.key,
      }));
    return [...people, ...teamOptions].slice(0, 12);
  }, [currentUserId, members, query, sharedSubjects, teams]);

  const addShare = async (subjectType: "user" | "team", subjectId: string) => {
    try {
      await createShare.mutateAsync({ subject_type: subjectType, subject_id: subjectId, access: newAccess });
      setQuery("");
      setPickerOpen(false);
    } catch {
      // Error surfaces through the mutation state below.
    }
  };

  const removeShare = async (share: WikiShare) => {
    setBusyId(share.id);
    try {
      await deleteShare.mutateAsync(share.id);
    } finally {
      setBusyId(null);
    }
  };

  const changeAccess = async (share: WikiShare, access: WikiShareAccess) => {
    if (share.access === access) return;
    setBusyId(share.id);
    try {
      await deleteShare.mutateAsync(share.id);
      await createShare.mutateAsync({
        subject_type: share.subject_type,
        subject_id: share.subject_id,
        access,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Share “{pageTitle || "Untitled"}”</DialogTitle>
          <DialogDescription>{accessCaption(visibility, workspaceName)}</DialogDescription>
        </DialogHeader>

        {disabled ? (
          <p className="flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0" />
            Only the page author or workspace admins can change sharing.
          </p>
        ) : null}

        <fieldset
          disabled={disabled || visibilityPending}
          className={cn("space-y-4", disabled && "opacity-70")}
        >
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground">Who can access</p>
            <div className="grid grid-cols-2 gap-1.5">
              {VISIBILITY_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = visibility === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (!active) onVisibilityChange(option.value);
                    }}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-primary/40 bg-accent text-accent-foreground"
                        : "border-border text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {needsShares ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-foreground">
                  {visibility === "team" ? "Teams with access" : "People with access"}
                </p>
                <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" size="sm" variant="outline" disabled={disabled}>
                      <Plus />
                      Add {visibility === "team" ? "teams" : "people"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-72 p-2">
                    <input
                      autoFocus
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search people and teams"
                      aria-label="Search people and teams"
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <div className="mt-2 flex items-center justify-between px-1">
                      <span className="text-2xs text-muted-foreground">Access</span>
                      <AccessToggle
                        value={newAccess}
                        label="New share access"
                        onChange={setNewAccess}
                      />
                    </div>
                    <ul className="mt-1 max-h-56 space-y-0.5 overflow-y-auto">
                      {candidates.length === 0 ? (
                        <li className="px-2 py-3 text-center text-xs text-muted-foreground">
                          {teamsQuery.isPending
                            ? "Loading…"
                            : "No matching people or teams."}
                        </li>
                      ) : (
                        candidates.map((candidate) => (
                          <li key={candidate.key}>
                            <button
                              type="button"
                              onClick={() => void addShare(candidate.subjectType, candidate.subjectId)}
                              disabled={createShare.isPending}
                              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                            >
                              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                                {candidate.subjectType === "team" ? (
                                  <Users className="size-3.5" />
                                ) : (
                                  <UserRound className="size-3.5" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate">{candidate.name}</span>
                                <span className="block truncate text-2xs text-muted-foreground">
                                  {candidate.hint}
                                </span>
                              </span>
                              <Plus className="size-3.5 text-muted-foreground" />
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  </PopoverContent>
                </Popover>
              </div>

              {sharesQuery.isPending ? (
                <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                  Loading access…
                </p>
              ) : sharesQuery.isError ? (
                <div className="flex items-center justify-between rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  <span>Couldn’t load access.</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void sharesQuery.refetch()}
                  >
                    Retry
                  </Button>
                </div>
              ) : shares.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                  No one has explicit access yet. Add {visibility === "team" ? "a team" : "a person"} above.
                </p>
              ) : (
                <ul className="space-y-1">
                  {shares.map((share) => (
                    <ShareRow
                      key={share.id}
                      share={share}
                      disabled={disabled}
                      busy={busyId === share.id}
                      onAccessChange={(access) => void changeAccess(share, access)}
                      onRemove={() => void removeShare(share)}
                    />
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {createShare.isError || deleteShare.isError ? (
            <p className="text-xs text-destructive">
              Something went wrong updating access. Please try again.
            </p>
          ) : null}
        </fieldset>
      </DialogContent>
    </Dialog>
  );
}

export { WikiShareDialog };
