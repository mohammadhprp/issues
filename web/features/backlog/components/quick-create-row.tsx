"use client";

import { Plus, X } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { ISSUE_TYPES, getIssueTypeMeta } from "@/lib/issue-meta";
import type { ID, IssueType } from "@/types";

import { useQuickCreateIssue } from "../hooks/use-backlog";

export interface QuickCreateRowProps {
  projectId: ID;
  statusId: ID | null;
  sprintId?: string | null;
  epicId?: string | null;
  label?: string;
}

/** Inline, keyboard-friendly issue creation at the top of a backlog group. */
function QuickCreateRow({
  projectId,
  statusId,
  sprintId,
  epicId,
  label = "Add issue",
}: QuickCreateRowProps) {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [type, setType] = React.useState<IssueType>("task");
  const mutation = useQuickCreateIssue(projectId);

  const canSubmit = title.trim().length > 0 && Boolean(statusId) && !mutation.isPending;

  function submit() {
    if (!canSubmit || !statusId) return;
    mutation.mutate(
      {
        title: title.trim(),
        type,
        status_id: statusId,
        priority: "medium",
        sprint_id: sprintId ?? null,
        epic_id: epicId ?? null,
      },
      {
        onSuccess: () => {
          setTitle("");
        },
      },
    );
  }

  if (!open) {
    return (
      <div className="px-2 py-1">
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs text-muted-foreground"
          onClick={() => setOpen(true)}
          disabled={!statusId}
        >
          <Plus />
          {label}
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex items-center gap-2 px-2 py-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Input
        autoFocus
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            setTitle("");
          }
        }}
        placeholder="Issue title…"
        aria-label="New issue title"
        className="h-8 flex-1 text-sm"
      />
      <SearchableSelect
        value={type}
        onValueChange={(value) => value && setType(value as IssueType)}
        options={ISSUE_TYPES.map((item) => ({
          value: item,
          label: getIssueTypeMeta(item).label,
        }))}
        placeholder="Type"
        searchPlaceholder="Search types…"
        aria-label="Issue type"
        className="h-8 w-[110px] text-xs"
      />
      <Button type="submit" size="sm" disabled={!canSubmit}>
        {mutation.isPending ? "Adding…" : "Add"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Cancel"
        onClick={() => {
          setOpen(false);
          setTitle("");
        }}
      >
        <X />
      </Button>
    </form>
  );
}

export { QuickCreateRow };
