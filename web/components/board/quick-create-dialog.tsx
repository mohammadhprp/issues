"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";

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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { toast } from "@/components/ui/toast";
import { createIssue } from "@/lib/api/issues";
import { ISSUE_TYPES, PRIORITIES, getIssueTypeMeta, getPriorityMeta } from "@/lib/issue-meta";
import { queryKeys } from "@/lib/query/keys";
import type { ID, IssueType, Priority, ProjectStatus } from "@/types";

export interface QuickCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: ID;
  statuses: ProjectStatus[];
  defaultStatusId: ID | null;
}

/** Minimal create-issue dialog used from a board column header. */
function QuickCreateDialog({
  open,
  onOpenChange,
  projectId,
  statuses,
  defaultStatusId,
}: QuickCreateDialogProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = React.useState("");
  const [statusId, setStatusId] = React.useState<string>(
    defaultStatusId ?? statuses[0]?.id ?? "",
  );
  const [type, setType] = React.useState<IssueType>("task");
  const [priority, setPriority] = React.useState<Priority>("medium");

  const mutation = useMutation({
    mutationFn: () =>
      createIssue(projectId, {
        title: title.trim(),
        type,
        status_id: statusId,
        priority,
      }),
    onSuccess: (issue) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.projects.board(projectId),
      });
      void queryClient.invalidateQueries({
        queryKey: ["projects", projectId, "issues"],
      });
      toast.success(`${issue.key} created`);
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error("Couldn't create issue", {
        description: error instanceof Error ? error.message : undefined,
      });
    },
  });

  const canSubmit = title.trim().length > 0 && Boolean(statusId) && !mutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create issue</DialogTitle>
          <DialogDescription>
            It will appear immediately in the selected column.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmit) mutation.mutate();
          }}
        >
          <Input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Issue title"
            aria-label="Issue title"
          />

          <div className="grid grid-cols-3 gap-2">
            <SearchableSelect
              value={statusId || null}
              onValueChange={(value) => value && setStatusId(value)}
              options={statuses.map((status) => ({ value: status.id, label: status.name }))}
              placeholder="Status"
              searchPlaceholder="Search statuses…"
              aria-label="Status"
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
              aria-label="Type"
            />

            <SearchableSelect
              value={priority}
              onValueChange={(value) => value && setPriority(value as Priority)}
              options={PRIORITIES.map((item) => ({
                value: item,
                label: getPriorityMeta(item).label,
              }))}
              placeholder="Priority"
              searchPlaceholder="Search priorities…"
              aria-label="Priority"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {mutation.isPending ? "Creating…" : "Create issue"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { QuickCreateDialog };
