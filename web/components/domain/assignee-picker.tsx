"use client";

import { Check, Search, UserRound } from "lucide-react";
import * as React from "react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { useSession } from "@/components/providers/session-provider";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { Member } from "@/types";

export interface AssigneePickerProps {
  value?: string | null;
  members: Member[];
  onChange: (userId: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

/** Searchable assignee picker backed by the workspace member list. */
function AssigneePicker({
  value,
  members,
  onChange,
  placeholder = "Unassigned",
  disabled,
  className,
}: AssigneePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const { user } = useSession();

  const me = React.useMemo(
    () => members.find((member) => member.user_id === user?.id) ?? null,
    [members, user?.id],
  );

  const selected = React.useMemo(
    () => members.find((member) => member.user_id === value) ?? null,
    [members, value],
  );

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return members;
    return members.filter(
      (member) =>
        member.name.toLowerCase().includes(needle) ||
        member.email.toLowerCase().includes(needle),
    );
  }, [members, query]);

  function select(userId: string | null) {
    onChange(userId);
    setOpen(false);
    setQuery("");
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          className={cn("w-full justify-start gap-2 font-normal", className)}
        >
          <UserAvatar user={selected} size="xs" showTooltip={false} />
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected ? selected.name : placeholder}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Search className="size-3.5 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people…"
            aria-label="Search assignees"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          <button
            type="button"
            onClick={() => select(null)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <UserRound className="size-4" />
            <span className="flex-1 text-left">Unassigned</span>
            {!value ? <Check className="size-4" /> : null}
          </button>
          {me && me.user_id !== value ? (
            <button
              type="button"
              onClick={() => select(me.user_id)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent"
            >
              <UserAvatar user={me} size="sm" showTooltip={false} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-left text-foreground">
                  Assign to me
                </span>
                <span className="block truncate text-left text-2xs text-muted-foreground">
                  {me.name}
                </span>
              </span>
            </button>
          ) : null}
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              No people found.
            </p>
          ) : (
            filtered.map((member) => (
              <button
                key={member.id}
                type="button"
                onClick={() => select(member.user_id)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent"
              >
                <UserAvatar user={member} size="sm" showTooltip={false} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-left text-foreground">
                    <span className="truncate">{member.name}</span>
                    {member.user_id === user?.id ? (
                      <span className="rounded bg-muted px-1 py-0.5 text-2xs text-muted-foreground">
                        You
                      </span>
                    ) : null}
                  </span>
                  <span className="block truncate text-left text-2xs text-muted-foreground">
                    {member.email}
                  </span>
                </span>
                {member.user_id === value ? <Check className="size-4" /> : null}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export { AssigneePicker };
