"use client";

import {
  Copy,
  ExternalLink,
  Link2,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import * as React from "react";

import { IssueKey } from "@/components/domain/issue-key";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { StatusBadge } from "@/components/domain/status-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type {
  Issue,
  IssueSummary,
  Label,
  Member,
  Project,
  ProjectStatus,
  Sprint,
} from "@/types";

import { CodeLinksBlock } from "@/components/issues/code-links-block";
import { InlineDescription, InlineTitle } from "@/components/issues/inline-edit";
import { MetadataPanel } from "@/components/issues/metadata-panel";
import { SubtaskList } from "@/components/issues/subtask-list";

import { AttachmentList } from "./AttachmentList";
import { ActivityTimeline } from "./ActivityTimeline";
import { CommentThread } from "./CommentThread";
import { LinkEditor } from "./LinkEditor";
import {
  useDeleteIssue,
  useIssue,
  useIssueActivity,
  useIssueCodeLinks,
  useProjectIssues,
  useStorageAvailability,
  useUpdateIssue,
} from "../hooks";
import { useCreateIssueContext } from "./CreateIssueProvider";
import type { StorageAvailability } from "../types";

export interface IssueDrawerProps {
  issueRef: string;
  project: Project;
  workspaceId: string;
  statuses: ProjectStatus[];
  labels: Label[];
  members: Member[];
  sprints: Sprint[];
  onClose: () => void;
  onOpenIssue: (issue: IssueSummary) => void;
}

function DrawerSkeleton() {
  return (
    <div className="grid flex-1 gap-6 p-5 md:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-4">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-6 w-full" />
        ))}
      </div>
    </div>
  );
}

/** Right-side issue detail drawer, deep-linked at `/issues/{key}`. */
export function IssueDrawer({
  issueRef,
  project,
  workspaceId,
  statuses,
  labels,
  members,
  sprints,
  onClose,
  onOpenIssue,
}: IssueDrawerProps) {
  const issueQuery = useIssue(issueRef);
  const issue = issueQuery.data ?? null;
  const issueId = issue?.id ?? null;

  const projectIssuesQuery = useProjectIssues(project.id);
  const allIssues = React.useMemo(
    () => projectIssuesQuery.data?.data ?? [],
    [projectIssuesQuery.data],
  );

  const activityQuery = useIssueActivity(issueId);
  const codeLinksQuery = useIssueCodeLinks(issueId);
  const storageQuery = useStorageAvailability(issueId, {
    projectId: project.id,
    workspaceId,
  });
  const update = useUpdateIssue();
  const remove = useDeleteIssue(project.id);
  const createContext = useCreateIssueContext();

  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const epics = React.useMemo(
    () => allIssues.filter((item) => item.type === "epic"),
    [allIssues],
  );
  const subtasks = React.useMemo(
    () => (issue ? allIssues.filter((item) => item.parent_id === issue.id) : []),
    [allIssues, issue],
  );

  const storage: StorageAvailability = storageQuery.isLoading
    ? "checking"
    : storageQuery.data ?? "available";

  const onUpdate = React.useCallback(
    (
      patch: Parameters<typeof update.mutate>[0]["input"],
      optimistic?: { issue?: Partial<Issue>; summary?: Partial<IssueSummary> },
    ) => {
      if (!issue) return;
      update.mutate({
        issueId: issue.id,
        projectId: project.id,
        input: patch,
        optimistic: optimistic?.issue,
        optimisticSummary: optimistic?.summary,
      });
    },
    [issue, project.id, update],
  );

  function copyLink() {
    if (typeof window === "undefined") return;
    void navigator.clipboard
      .writeText(window.location.href)
      .then(() => toast.success("Link copied to clipboard"))
      .catch(() => toast.error("Could not copy the link"));
  }

  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent width="xl" className="gap-0">
        <DrawerTitle className="sr-only">
          {issue ? `${issue.key}: ${issue.title}` : "Issue details"}
        </DrawerTitle>
        <DrawerDescription className="sr-only">
          Issue detail with editable fields, subtasks, links, comments and activity.
        </DrawerDescription>

        <DrawerHeader>
          {issue ? (
            <>
              <TypeIcon type={issue.type} />
              <IssueKey issueKey={issue.key} />
              <span className="h-4 w-px bg-border" aria-hidden />
              <StatusBadge status={issue.status} />
              <PriorityBadge priority={issue.priority} hideLabel />
            </>
          ) : (
            <Skeleton className="h-4 w-40" />
          )}
          <div className="ml-auto flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Copy issue link"
              title="Copy link"
              onClick={copyLink}
            >
              <Link2 />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="More actions"
                  title="More actions"
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={copyLink}>
                  <Copy />
                  Copy link
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    if (typeof window !== "undefined") {
                      window.open(window.location.href, "_blank", "noopener");
                    }
                  }}
                >
                  <ExternalLink />
                  Open in new tab
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  destructive
                  onSelect={() => setConfirmDelete(true)}
                >
                  <Trash2 />
                  Delete issue
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </DrawerHeader>

        {issueQuery.isPending ? (
          <DrawerSkeleton />
        ) : issueQuery.isError || !issue ? (
          <ErrorState
            error={issueQuery.error}
            onRetry={() => void issueQuery.refetch()}
            className="flex-1"
          />
        ) : (
          <DrawerBody className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 space-y-6">
              <InlineTitle
                value={issue.title}
                onSave={(title) => onUpdate({ title })}
                disabled={update.isPending}
              />
              <InlineDescription
                value={issue.description}
                onSave={(description) =>
                  onUpdate({ description: description.trim() ? description : "" })
                }
                disabled={update.isPending}
                members={members}
              />

              <SubtaskList
                subtasks={subtasks}
                isLoading={projectIssuesQuery.isLoading}
                onOpen={onOpenIssue}
                onAddSubtask={() =>
                  createContext.openCreate({
                    projectId: project.id,
                    defaults: {
                      type: "subtask",
                      parent_id: issue.id,
                      epic_id: issue.epic_id ?? undefined,
                    },
                  })
                }
              />

              <LinkEditor
                issueId={issue.id}
                links={issue.links}
                candidates={allIssues.filter((item) => item.id !== issue.id)}
                disabled={update.isPending}
              />

              <AttachmentList
                issueId={issue.id}
                attachments={issue.attachments}
                storage={storage}
                context={{ projectId: project.id, workspaceId }}
              />

              <CodeLinksBlock
                links={codeLinksQuery.data}
                isLoading={codeLinksQuery.isLoading}
                error={codeLinksQuery.error}
                onRetry={() => void codeLinksQuery.refetch()}
              />

              <CommentThread issueId={issue.id} members={members} />

              <ActivityTimeline
                entries={activityQuery.data ?? []}
                isLoading={activityQuery.isLoading}
                isError={activityQuery.isError}
                onRetry={() => void activityQuery.refetch()}
                statuses={statuses}
                members={members}
                sprints={sprints}
                epics={epics}
              />
            </div>

            <aside
              aria-label="Issue metadata"
              className={cn("min-w-0 md:border-l md:border-border md:pl-5")}
            >
              <MetadataPanel
                issue={issue}
                project={project}
                statuses={statuses}
                labels={labels}
                members={members}
                sprints={sprints}
                epics={epics}
                onUpdate={onUpdate}
                disabled={update.isPending}
              />
            </aside>
          </DrawerBody>
        )}

        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`Delete ${issue?.key ?? "issue"}?`}
          description="The issue is archived (soft-deleted) and removed from lists."
          confirmLabel="Delete"
          destructive
          onConfirm={async () => {
            if (!issue) return;
            await remove.mutateAsync(issue.id);
            onClose();
          }}
        />
      </DrawerContent>
    </Drawer>
  );
}
